import { useEffect, useState } from "react";
import { supabase } from "./lib/supabase";
import * as pdfjs from "pdfjs-dist";
import pdfjsWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import "./Kartice.css";

pdfjs.GlobalWorkerOptions.workerSrc = pdfjsWorker;

const API_URL = "http://localhost:5000";

export default function Kartice({ session }) {
  const [materials, setMaterials] = useState([]);
  const [savedSets, setSavedSets] = useState([]);
  const [selectedMaterial, setSelectedMaterial] = useState("");
  const [cardCount, setCardCount] = useState(10);
  const [language, setLanguage] = useState("Bosanski");
  const [loadingMaterials, setLoadingMaterials] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [loadingSets, setLoadingSets] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [activeSet, setActiveSet] = useState(null);
  const [queue, setQueue] = useState([]);
  const [revealed, setRevealed] = useState(false);
  const [knownCount, setKnownCount] = useState(0);
  const [repeatCount, setRepeatCount] = useState(0);
  const [rephrasing, setRephrasing] = useState(false);

  useEffect(() => {
    if (!session?.user?.id) return;

    let cancelled = false;

    async function loadData() {
      setLoadingMaterials(true);
      setLoadingSets(true);
      setError("");

      const [materialsResult, setsResult] = await Promise.all([
        supabase
          .from("materials")
          .select("id, title, subject, file_name, file_path")
          .eq("user_id", session.user.id)
          .order("created_at", { ascending: false }),
        supabase
          .from("flashcard_sets")
          .select("*")
          .eq("user_id", session.user.id)
          .order("created_at", { ascending: false })
      ]);

      if (cancelled) return;

      if (materialsResult.error) {
        console.error("Greška pri učitavanju materijala:", materialsResult.error);
        setError(`Ne mogu učitati materijale: ${materialsResult.error.message}`);
      } else {
        const list = materialsResult.data || [];
        setMaterials(list);
        if (list.length > 0) setSelectedMaterial(list[0].id);
      }

      if (setsResult.error) {
        console.error("Greška pri učitavanju kartica:", setsResult.error);
        setError((previous) =>
          previous
            ? `${previous} | Historija kartica: ${setsResult.error.message}`
            : `Ne mogu učitati sačuvane kartice: ${setsResult.error.message}`
        );
      } else {
        setSavedSets(setsResult.data || []);
      }

      setLoadingMaterials(false);
      setLoadingSets(false);
    }

    loadData();

    return () => {
      cancelled = true;
    };
  }, [session?.user?.id]);

  async function extractPdfText(material) {
    if (!material?.file_path) {
      throw new Error("Odabrani materijal nema sačuvanu putanju PDF datoteke.");
    }

    const { data: file, error: downloadError } = await supabase.storage
      .from("materials")
      .download(material.file_path);

    if (downloadError) throw downloadError;
    if (!file) throw new Error("PDF datoteka nije pronađena.");

    const buffer = await file.arrayBuffer();
    const pdf = await pdfjs.getDocument({
      data: new Uint8Array(buffer)
    }).promise;

    let text = "";

    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      const pageText = content.items
        .map((item) => ("str" in item ? item.str : ""))
        .join(" ");

      text += `${pageText}\n`;

      if (text.length >= 50000) break;
    }

    text = text.trim();

    if (!text) {
      throw new Error(
        "Nisam uspjela pročitati tekst iz ovog PDF-a. Ako je dokument skeniran kao slika, prvo mu je potreban OCR."
      );
    }

    return text.slice(0, 50000);
  }

  async function generateCards(event) {
    event.preventDefault();
    setError("");
    setNotice("");

    const material = materials.find(
      (item) => String(item.id) === String(selectedMaterial)
    );

    if (!material) {
      setError("Prvo odaberi materijal za učenje.");
      return;
    }

    setGenerating(true);

    try {
      const materialText = await extractPdfText(material);

      const response = await fetch(`${API_URL}/api/flashcards`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          materialText,
          materialTitle: material.title || material.file_name || "Materijal",
          cardCount: Number(cardCount),
          language
        })
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Generisanje kartica nije uspjelo.");
      }

      const { data: savedSet, error: saveError } = await supabase
        .from("flashcard_sets")
        .insert({
          user_id: session.user.id,
          material_id: material.id,
          title: result.title || `Kartice: ${material.title}`,
          material_title: material.title || material.file_name || "Materijal",
          cards: result.cards,
          completed: false
        })
        .select()
        .single();

      if (saveError) throw saveError;

      setSavedSets((previous) => [savedSet, ...previous]);
      startStudying(savedSet);
      setNotice("Kartice su uspješno napravljene i sačuvane. 💜");
    } catch (err) {
      console.error("Greška pri generisanju kartica:", err);
      setError(err.message || "Došlo je do greške pri generisanju kartica.");
    } finally {
      setGenerating(false);
    }
  }

  function startStudying(deck) {
    const cards = Array.isArray(deck.cards) ? deck.cards : [];

    if (!cards.length) {
      setError("Ovaj set trenutno nema kartica.");
      return;
    }

    setActiveSet(deck);
    setQueue(cards.map((card, index) => ({
      ...card,
      cardKey: `${deck.id}-${index}-${Date.now()}`
    })));
    setKnownCount(0);
    setRepeatCount(0);
    setRevealed(false);
    setError("");
    setNotice("");
  }

  async function markKnown() {
    setKnownCount((count) => count + 1);
    setRevealed(false);

    const remaining = queue.slice(1);
    setQueue(remaining);

    if (remaining.length === 0 && activeSet?.id) {
      const { error: updateError } = await supabase
        .from("flashcard_sets")
        .update({ completed: true })
        .eq("id", activeSet.id)
        .eq("user_id", session.user.id);

      if (updateError) {
        console.error("Nisam uspjela označiti set kao završen:", updateError);
      } else {
        setSavedSets((previous) =>
          previous.map((set) =>
            set.id === activeSet.id ? { ...set, completed: true } : set
          )
        );
      }
    }
  }

  async function repeatCard() {
    const currentCard = queue[0];
    if (!currentCard || rephrasing) return;

    setRephrasing(true);
    setError("");

    try {
      const response = await fetch(`${API_URL}/api/flashcards/rephrase`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: currentCard.question,
          previousQuestion: currentCard.question,
          answer: currentCard.answer,
          language
        })
      });

      const result = await response.json();

      if (!response.ok || !result.success || !result.question) {
        throw new Error(result.message || "Pitanje nije moguće preformulisati.");
      }

      const updatedCard = {
        ...currentCard,
        question: result.question,
        cardKey: `${currentCard.cardKey}-repeat-${repeatCount + 1}`
      };

      setQueue((previous) => [...previous.slice(1), updatedCard]);
      setRepeatCount((count) => count + 1);
      setRevealed(false);
    } catch (err) {
      console.error("Greška pri ponavljanju kartice:", err);
      setError(err.message || "Došlo je do greške pri ponavljanju kartice.");
    } finally {
      setRephrasing(false);
    }
  }

  function leaveStudy() {
    setActiveSet(null);
    setQueue([]);
    setRevealed(false);
    setError("");
    setNotice("");
  }

  const currentCard = queue[0];
  const totalCards = Array.isArray(activeSet?.cards) ? activeSet.cards.length : 0;
  const completedCount = Math.min(knownCount, totalCards);
  const progress = totalCards
    ? Math.round((completedCount / totalCards) * 100)
    : 0;

  if (activeSet && queue.length === 0) {
    return (
      <div className="flashcards-page">
        <div className="flashcards-heading">
          <p className="flashcards-eyebrow">LIJEPO NAPREDUJEŠ</p>
          <h2>Bravo, završila si! <span>✦</span></h2>
          <p>Svako ponavljanje je još jedan korak prema sigurnijem znanju.</p>
        </div>

        <section className="flashcards-finished">
          <div className="finished-illustration">🌷</div>
          <h3>Sesija je završena!</h3>
          <p>
            Prešla si sve kartice iz seta <strong>{activeSet.title}</strong>.
          </p>
          <div className="finished-stats">
            <div>
              <strong>{knownCount}</strong>
              <span>Označeno „Znam“</span>
            </div>
            <div>
              <strong>{repeatCount}</strong>
              <span>Ponovljenih kartica</span>
            </div>
          </div>
          <button className="flash-primary-button" onClick={leaveStudy}>
            Nazad na moje kartice
          </button>
        </section>
      </div>
    );
  }

  if (activeSet && currentCard) {
    return (
      <div className="flashcards-page">
        <div className="flashcards-heading study-heading">
          <button className="flash-back-button" onClick={leaveStudy}>
            ← Svi setovi
          </button>
          <p className="flashcards-eyebrow">VRIJEME JE ZA PONAVLJANJE</p>
          <h2>{activeSet.title} <span>✧</span></h2>
          <p>{activeSet.material_title || "Tvoj materijal za učenje"}</p>
        </div>

        <section className="flash-study-panel">
          <div className="flash-progress-top">
            <span>Kartica {completedCount + 1} od {totalCards}</span>
            <span>{progress}% završeno</span>
          </div>
          <div className="flash-progress-track">
            <div className="flash-progress-fill" style={{ width: `${progress}%` }} />
          </div>

          <button
            type="button"
            className={`flash-question-card ${revealed ? "is-revealed" : ""}`}
            onClick={() => setRevealed((value) => !value)}
            aria-label={revealed ? "Prikaži pitanje" : "Otkrij odgovor"}
          >
            <span className="flash-card-label">
              {revealed ? "ODGOVOR" : "PITANJE"}
            </span>
            <span className="flash-card-text">
              {revealed ? currentCard.answer : currentCard.question}
            </span>
            <span className="flash-card-hint">
              {revealed ? "Klikni da se vratiš na pitanje" : "Klikni na karticu da otkriješ odgovor"}
            </span>
          </button>

          {!revealed ? (
            <button
              type="button"
              className="flash-reveal-button"
              onClick={() => setRevealed(true)}
            >
              Otkrij odgovor
            </button>
          ) : (
            <div className="flash-study-actions">
              <button
                type="button"
                className="flash-repeat-button"
                onClick={repeatCard}
                disabled={rephrasing}
              >
                {rephrasing ? "Preformulišem..." : "↻ Ponovi"}
              </button>
              <button
                type="button"
                className="flash-known-button"
                onClick={markKnown}
                disabled={rephrasing}
              >
                ✓ Znam
              </button>
            </div>
          )}

          <p className="flash-repeat-note">
            Ako odabereš „Ponovi“, pitanje će se vratiti kasnije u novoj formulaciji.
          </p>
          {error && <p className="flash-error">{error}</p>}
        </section>
      </div>
    );
  }

  return (
    <div className="flashcards-page">
      <div className="flashcards-heading">
        <p className="flashcards-eyebrow">PAMETNIJE UČENJE, KORAK PO KORAK</p>
        <h2>Kartice za učenje <span>✧</span></h2>
        <p>
          Pretvori svoje materijale u kartice, provjeri znanje i ponovi ono što ti
          još nije sasvim jasno.
        </p>
      </div>

      <section className="flash-create-panel">
        <div className="flash-panel-heading">
          <div className="flash-panel-icon">✦</div>
          <div>
            <h3>Napravi novi set kartica</h3>
            <p>Odaberi jedan od svojih PDF materijala, a Libria će pripremiti pitanja i odgovore.</p>
          </div>
        </div>

        <form className="flash-create-form" onSubmit={generateCards}>
          <div className="flash-form-field">
            <label htmlFor="flash-material">Materijal za učenje</label>
            <select
              id="flash-material"
              value={selectedMaterial}
              onChange={(event) => setSelectedMaterial(event.target.value)}
              disabled={loadingMaterials || materials.length === 0}
            >
              {materials.length === 0 && (
                <option value="">
                  {loadingMaterials ? "Učitavam materijale..." : "Nema dostupnih materijala"}
                </option>
              )}
              {materials.map((material) => (
                <option key={material.id} value={material.id}>
                  {material.title || material.file_name || "Materijal bez naziva"}
                </option>
              ))}
            </select>
          </div>

          <div className="flash-form-row">
            <div className="flash-form-field">
              <label htmlFor="flash-count">Broj kartica</label>
              <select
                id="flash-count"
                value={cardCount}
                onChange={(event) => setCardCount(Number(event.target.value))}
              >
                <option value={5}>5 kartica</option>
                <option value={10}>10 kartica</option>
                <option value={15}>15 kartica</option>
                <option value={20}>20 kartica</option>
                <option value={30}>30 kartica</option>
              </select>
            </div>

            <div className="flash-form-field">
              <label htmlFor="flash-language">Jezik kartica</label>
              <select
                id="flash-language"
                value={language}
                onChange={(event) => setLanguage(event.target.value)}
              >
                <option>Bosanski</option>
                <option>English</option>
              </select>
            </div>
          </div>

          <button
            type="submit"
            className="flash-primary-button"
            disabled={generating || loadingMaterials || materials.length === 0}
          >
            {generating ? "Libria priprema kartice..." : "✧ Generiši kartice"}
          </button>
        </form>

        {generating && (
          <p className="flash-loading-note">
            Čitam materijal i pripremam pitanja. Ovo može potrajati nekoliko trenutaka. 💜
          </p>
        )}
        {error && <p className="flash-error">{error}</p>}
        {notice && <p className="flash-success">{notice}</p>}

        {!loadingMaterials && materials.length === 0 && (
          <div className="flash-empty-materials">
            <span>▤</span>
            <p>Još nemaš učitanih materijala.</p>
            <small>Prvo dodaj PDF u odjeljku „Moji materijali“.</small>
          </div>
        )}
      </section>

      <section className="flash-library-section">
        <div className="flash-library-heading">
          <div>
            <h3>Moji sačuvani setovi</h3>
            <p>Kartice koje si ranije napravila čekaju te ovdje.</p>
          </div>
          <span className="flash-set-count">
            {loadingSets ? "..." : `${savedSets.length} setova`}
          </span>
        </div>

        {loadingSets ? (
          <div className="flash-library-empty">Učitavam tvoje kartice... 💜</div>
        ) : savedSets.length === 0 ? (
          <div className="flash-library-empty">
            <div className="flash-empty-icon">▧</div>
            <h4>Ovdje će biti tvoje kartice</h4>
            <p>Napravi prvi set i moći ćeš mu se vratiti kad god poželiš.</p>
          </div>
        ) : (
          <div className="flash-set-grid">
            {savedSets.map((set) => (
              <article className="flash-set-card" key={set.id}>
                <div className="flash-set-card-icon">▧</div>
                <div className="flash-set-card-content">
                  <h4>{set.title}</h4>
                  <p>{set.material_title || "Materijal za učenje"}</p>
                  <span>{Array.isArray(set.cards) ? set.cards.length : 0} kartica</span>
                </div>
                <div className="flash-set-card-footer">
                  <span className={set.completed ? "flash-completed-label" : "flash-progress-label"}>
                    {set.completed ? "✓ Završeno" : "Za učenje"}
                  </span>
                  <button type="button" onClick={() => startStudying(set)}>
                    Otvori →
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
