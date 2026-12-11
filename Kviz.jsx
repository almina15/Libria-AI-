
import { useEffect, useState } from "react";
import { supabase } from "./lib/supabase";
import * as pdfjsLib from "pdfjs-dist";
import pdfjsWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import "./Kviz.css";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

export default function Kviz({ session }) {
  const [materials, setMaterials] = useState([]);
  const [selectedMaterial, setSelectedMaterial] = useState("");
  const [questionCount, setQuestionCount] = useState("10");
  const [difficulty, setDifficulty] = useState("Srednji");

  const [loadingMaterials, setLoadingMaterials] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");

  const [quiz, setQuiz] = useState(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState(null);
  const [checked, setChecked] = useState(false);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);

  const [userAnswers, setUserAnswers] = useState([]);
  const [showReview, setShowReview] = useState(false);

  const [quizHistory, setQuizHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [historyError, setHistoryError] = useState("");
  const [savingResult, setSavingResult] = useState(false);
  const [saveStatus, setSaveStatus] = useState("");

  useEffect(() => {
    async function loadData() {
      if (!session?.user?.id) {
        setLoadingMaterials(false);
        setLoadingHistory(false);
        return;
      }

      const [materialsResult, historyResult] = await Promise.all([
        supabase
          .from("materials")
          .select("id, title, subject, file_name, file_path")
          .eq("user_id", session.user.id)
          .order("created_at", { ascending: false }),

        supabase
          .from("quizzes")
          .select("*")
          .eq("user_id", session.user.id)
          .order("created_at", { ascending: false }),
      ]);

      if (materialsResult.error) {
        setError("Nismo uspjeli učitati tvoju literaturu.");
        console.error("Materials error:", materialsResult.error);
      } else {
        setMaterials(materialsResult.data || []);
      }

      if (historyResult.error) {
        console.error("Quiz history error:", historyResult.error);
        setHistoryError(
          `Greška pri učitavanju historije: ${historyResult.error.message}`
        );
      } else {
        setQuizHistory(historyResult.data || []);
        setHistoryError("");
      }

      setLoadingMaterials(false);
      setLoadingHistory(false);
    }

    loadData();
  }, [session?.user?.id]);

  async function extractPdfText(material) {
    const { data: file, error: downloadError } = await supabase.storage
      .from("materials")
      .download(material.file_path);

    if (downloadError || !file) {
      throw new Error("Ne možemo preuzeti odabrani PDF dokument.");
    }

    const buffer = await file.arrayBuffer();

    const pdf = await pdfjsLib.getDocument({
      data: new Uint8Array(buffer),
    }).promise;

    let extractedText = "";

    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();

      const pageText = content.items
        .map((item) => ("str" in item ? item.str : ""))
        .join(" ");

      extractedText += `${pageText}\n`;
    }

    const cleanText = extractedText.replace(/\s+/g, " ").trim();

    if (cleanText.length < 100) {
      throw new Error(
        "Ovaj PDF nema dovoljno teksta koji se može pročitati. Ako je dokument skeniran kao slika, trenutno nije podržan."
      );
    }

    return cleanText.slice(0, 50000);
  }

  async function generateQuiz(event) {
    event.preventDefault();
    setError("");

    const material = materials.find(
      (item) => item.id === selectedMaterial
    );

    if (!material) {
      setError("Prvo odaberi materijal za kviz.");
      return;
    }

    setGenerating(true);

    try {
      const materialText = await extractPdfText(material);

      const response = await fetch("http://localhost:5000/api/quiz", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          materialText,
          materialTitle: material.title,
          questionCount: Number(questionCount),
          difficulty,
          language: "Bosanski",
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Kviz trenutno nije moguće generisati."
        );
      }

      if (!Array.isArray(data.questions) || data.questions.length === 0) {
        throw new Error("AI nije generisao pitanja. Pokušaj ponovo.");
      }

      setQuiz({
        ...data,
        materialTitle: data.materialTitle || material.title,
      });

      setCurrentIndex(0);
      setSelectedAnswer(null);
      setChecked(false);
      setScore(0);
      setFinished(false);
      setUserAnswers([]);
      setShowReview(false);
      setSaveStatus("");
    } catch (err) {
      console.error("Quiz generation error:", err);
      setError(err.message || "Došlo je do greške pri generisanju kviza.");
    } finally {
      setGenerating(false);
    }
  }

  function checkAnswer() {
    if (selectedAnswer === null || checked) return;

    const currentQuestion = quiz.questions[currentIndex];

    setUserAnswers((previous) => {
      const updated = [...previous];
      updated[currentIndex] = selectedAnswer;
      return updated;
    });

    if (selectedAnswer === currentQuestion.correctAnswer) {
      setScore((previous) => previous + 1);
    }

    setChecked(true);
  }

  async function saveCompletedQuiz() {
    if (!session?.user?.id || !quiz) return;

    setSavingResult(true);
    setSaveStatus("");

    const finalPercentage = Math.round(
      (score / quiz.questions.length) * 100
    );

    const newQuiz = {
      user_id: session.user.id,
      material_id: selectedMaterial || null,
      title: quiz.materialTitle || quiz.title || "Kviz",
      difficulty,
      questions: quiz.questions,
      user_answers: userAnswers,
      score,
      total_questions: quiz.questions.length,
      percentage: finalPercentage,
      completed: true,
    };

    const { data, error: saveError } = await supabase
      .from("quizzes")
      .insert([newQuiz])
      .select()
      .single();

    if (saveError) {
      console.error("Saving quiz error:", saveError);
      setSaveStatus(`Rezultat nije sačuvan: ${saveError.message}`);
    } else {
      setQuizHistory((previous) => [data, ...previous]);
      setSaveStatus("Tvoj rezultat je uspješno sačuvan! 💜");
    }

    setSavingResult(false);
  }

  async function nextQuestion() {
    if (currentIndex === quiz.questions.length - 1) {
      setFinished(true);
      setShowReview(false);
      await saveCompletedQuiz();
      return;
    }

    setCurrentIndex((previous) => previous + 1);
    setSelectedAnswer(null);
    setChecked(false);
  }

  function retryQuiz() {
    setCurrentIndex(0);
    setSelectedAnswer(null);
    setChecked(false);
    setScore(0);
    setFinished(false);
    setUserAnswers([]);
    setShowReview(false);
    setSaveStatus("");
  }

  function resetQuiz() {
    setQuiz(null);
    setCurrentIndex(0);
    setSelectedAnswer(null);
    setChecked(false);
    setScore(0);
    setFinished(false);
    setUserAnswers([]);
    setShowReview(false);
    setError("");
    setSaveStatus("");
  }

  function abandonQuiz() {
    const confirmed = window.confirm(
      "Želiš li odustati od ovog kviza? Trenutni pokušaj neće biti sačuvan."
    );

    if (confirmed) {
      resetQuiz();
    }
  }

  function openSavedQuiz(savedQuiz) {
    setQuiz({
      title: savedQuiz.title,
      materialTitle: savedQuiz.title,
      questions: savedQuiz.questions,
    });

    setUserAnswers(savedQuiz.user_answers || []);
    setScore(savedQuiz.score || 0);
    setDifficulty(savedQuiz.difficulty || "Srednji");
    setCurrentIndex(0);
    setSelectedAnswer(null);
    setChecked(false);
    setFinished(true);
    setShowReview(true);
    setSaveStatus("");
    setError("");
  }

  const currentQuestion = quiz?.questions?.[currentIndex];

  const percentage = quiz
    ? Math.round((score / quiz.questions.length) * 100)
    : 0;

  return (
    <div className="quiz-page">
      <div className="quiz-heading">
        <div>
          <span className="quiz-eyebrow">PROVJERI SVOJE ZNANJE</span>
          <h1>Kvizovi <span>✦</span></h1>
          <p>
            Pretvori svoju literaturu u interaktivni kviz uz pomoć Libria AI.
          </p>
        </div>
        <div className="quiz-heading-icon">☷</div>
      </div>

      {!quiz && (
        <>
          <section className="quiz-setup-card">
            <div className="quiz-setup-title">
              <div className="quiz-setup-icon">✧</div>
              <div>
                <h2>Kreiraj svoj kviz</h2>
                <p>Odaberi materijal, a Libria će pripremiti pitanja za tebe.</p>
              </div>
            </div>

            <form onSubmit={generateQuiz}>
              <div className="quiz-form-field">
                <label htmlFor="quiz-material">Materijal za učenje</label>

                {loadingMaterials ? (
                  <div className="quiz-loading-materials">
                    Učitavamo tvoju biblioteku...
                  </div>
                ) : materials.length === 0 ? (
                  <div className="quiz-no-materials">
                    <span>📚</span>
                    <div>
                      <strong>Još nemaš dodanih materijala.</strong>
                      <p>Prvo dodaj PDF u sekciji „Moji materijali“.</p>
                    </div>
                  </div>
                ) : (
                  <select
                    id="quiz-material"
                    value={selectedMaterial}
                    onChange={(event) => setSelectedMaterial(event.target.value)}
                    required
                  >
                    <option value="">Odaberi PDF dokument</option>
                    {materials.map((material) => (
                      <option key={material.id} value={material.id}>
                        {material.title}
                        {material.subject ? ` · ${material.subject}` : ""}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="quiz-options-grid">
                <div className="quiz-form-field">
                  <label htmlFor="quiz-count">Broj pitanja</label>
                  <select
                    id="quiz-count"
                    value={questionCount}
                    onChange={(event) => setQuestionCount(event.target.value)}
                  >
                    <option value="5">5 pitanja</option>
                    <option value="10">10 pitanja</option>
                    <option value="15">15 pitanja</option>
                    <option value="20">20 pitanja</option>
                  </select>
                </div>

                <div className="quiz-form-field">
                  <label htmlFor="quiz-difficulty">Težina kviza</label>
                  <select
                    id="quiz-difficulty"
                    value={difficulty}
                    onChange={(event) => setDifficulty(event.target.value)}
                  >
                    <option value="Lagani">Lagani</option>
                    <option value="Srednji">Srednji</option>
                    <option value="Teški">Teški</option>
                  </select>
                </div>
              </div>

              {error && <p className="quiz-error">{error}</p>}

              <button
                type="submit"
                className="quiz-generate-button"
                disabled={generating || loadingMaterials || materials.length === 0}
              >
                {generating ? (
                  <>✧ Libria priprema tvoj kviz...</>
                ) : (
                  <>✦ Generiši kviz</>
                )}
              </button>

              {generating && (
                <p className="quiz-generating-hint">
                  Čitamo tvoj materijal i pripremamo pitanja. Ovo može potrajati
                  nekoliko trenutaka.
                </p>
              )}
            </form>
          </section>

          <section className="quiz-history-section">
            <div className="quiz-history-heading">
              <div>
                <span className="quiz-eyebrow">TVOJ NAPREDAK</span>
                <h2>Historija kvizova</h2>
                <p>Ovdje možeš pronaći sve kvizove koje si završila.</p>
              </div>
              <div className="quiz-history-icon">↻</div>
            </div>

            {loadingHistory ? (
              <p className="quiz-history-message">
                Učitavamo tvoju historiju...
              </p>
            ) : historyError ? (
              <p className="quiz-history-message quiz-error">
                {historyError}
              </p>
            ) : quizHistory.length === 0 ? (
              <div className="quiz-history-empty">
                <span>📖</span>
                <strong>Još nemaš završenih kvizova.</strong>
                <p>
                  Kada završiš svoj prvi kviz, ovdje će se pojaviti tvoj rezultat.
                </p>
              </div>
            ) : (
              <div className="quiz-history-list">
                {quizHistory.map((savedQuiz) => (
                  <article className="quiz-history-item" key={savedQuiz.id}>
                    <div className="quiz-history-item-main">
                      <div className="quiz-history-item-icon">✧</div>
                      <div>
                        <h3>{savedQuiz.title}</h3>
                        <p>
                          {new Date(savedQuiz.created_at).toLocaleDateString(
                            "bs-BA",
                            {
                              day: "numeric",
                              month: "long",
                              year: "numeric",
                            }
                          )}
                          {" · "}
                          {savedQuiz.difficulty || "Srednji"} nivo
                        </p>
                      </div>
                    </div>

                    <div className="quiz-history-result">
                      <strong>{savedQuiz.percentage}%</strong>
                      <span>
                        {savedQuiz.score}/{savedQuiz.total_questions} tačnih
                      </span>
                    </div>

                    <button
                      type="button"
                      className="quiz-history-open"
                      onClick={() => openSavedQuiz(savedQuiz)}
                    >
                      Pregledaj →
                    </button>
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {quiz && !finished && currentQuestion && (
        <section className="quiz-question-card">
          <button
            type="button"
            className="quiz-abandon-button"
            onClick={abandonQuiz}
          >
            ← Odustani od kviza
          </button>

          <div className="quiz-progress-top">
            <span>{quiz.title || "Tvoj kviz"}</span>
            <span>
              Pitanje {currentIndex + 1} od {quiz.questions.length}
            </span>
          </div>

          <div className="quiz-progress-track">
            <div
              className="quiz-progress-fill"
              style={{
                width: `${((currentIndex + 1) / quiz.questions.length) * 100}%`,
              }}
            />
          </div>

          <div className="quiz-question-meta">
            <span>{difficulty}</span>
            <span>{quiz.materialTitle || "Materijal za učenje"}</span>
          </div>

          <h2 className="quiz-question-text">{currentQuestion.question}</h2>

          <div className="quiz-answers">
            {currentQuestion.options.map((option, index) => {
              const isCorrect =
                checked && index === currentQuestion.correctAnswer;

              const isWrong =
                checked &&
                index === selectedAnswer &&
                index !== currentQuestion.correctAnswer;

              return (
                <button
                  type="button"
                  key={index}
                  className={[
                    "quiz-answer",
                    selectedAnswer === index ? "selected" : "",
                    isCorrect ? "correct" : "",
                    isWrong ? "wrong" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  onClick={() => {
                    if (!checked) setSelectedAnswer(index);
                  }}
                  disabled={checked}
                >
                  <span className="quiz-answer-letter">
                    {String.fromCharCode(65 + index)}
                  </span>
                  <span>{option}</span>
                  {isCorrect && <span className="quiz-answer-status">✓</span>}
                  {isWrong && <span className="quiz-answer-status">×</span>}
                </button>
              );
            })}
          </div>

          {checked && (
            <div
              className={`quiz-explanation ${
                selectedAnswer === currentQuestion.correctAnswer
                  ? "is-correct"
                  : "is-wrong"
              }`}
            >
              <strong>
                {selectedAnswer === currentQuestion.correctAnswer
                  ? "Odlično! Tačan odgovor. ✨"
                  : "Nema veze, uči se i iz grešaka! 💜"}
              </strong>
              <p>
                {currentQuestion.explanation ||
                  "Nema dodatnog objašnjenja za ovo pitanje."}
              </p>
            </div>
          )}

          <div className="quiz-question-footer">
            <span>
              ✦ {score} {score === 1 ? "tačan odgovor" : "tačnih odgovora"}
            </span>

            {!checked ? (
              <button
                type="button"
                className="quiz-next-button"
                onClick={checkAnswer}
                disabled={selectedAnswer === null}
              >
                Provjeri odgovor →
              </button>
            ) : (
              <button
                type="button"
                className="quiz-next-button"
                onClick={nextQuestion}
                disabled={savingResult}
              >
                {currentIndex === quiz.questions.length - 1
                  ? savingResult
                    ? "Čuvamo rezultat..."
                    : "Završi kviz"
                  : "Sljedeće pitanje →"}
              </button>
            )}
          </div>
        </section>
      )}

      {quiz && finished && (
        <section className="quiz-result-card">
          {!showReview ? (
            <>
              <div className="quiz-result-icon">
                {percentage >= 80 ? "🏆" : percentage >= 50 ? "🌸" : "💜"}
              </div>

              <span className="quiz-eyebrow">KVIZ JE ZAVRŠEN</span>

              <h2>
                {percentage >= 80
                  ? "Fantastičan rezultat!"
                  : percentage >= 50
                    ? "Odlično napreduješ!"
                    : "Svaki pokušaj se računa!"}
              </h2>

              <p className="quiz-result-description">
                Završila si kviz iz materijala:{" "}
                <strong>{quiz.materialTitle || "Materijal za učenje"}</strong>
              </p>

              <div className="quiz-result-score">
                <strong>{percentage}%</strong>
                <span>uspješnosti</span>
              </div>

              <div className="quiz-result-stats">
                <div>
                  <strong>{score}</strong>
                  <span>Tačnih odgovora</span>
                </div>
                <div>
                  <strong>{quiz.questions.length - score}</strong>
                  <span>Netačnih odgovora</span>
                </div>
                <div>
                  <strong>{quiz.questions.length}</strong>
                  <span>Ukupno pitanja</span>
                </div>
              </div>

              {saveStatus && (
                <p className="quiz-save-status">{saveStatus}</p>
              )}

              <div className="quiz-result-actions">
                <button
                  type="button"
                  className="quiz-generate-button"
                  onClick={() => setShowReview(true)}
                >
                  ☷ Pregledaj odgovore
                </button>

                <button
                  type="button"
                  className="quiz-secondary-button"
                  onClick={retryQuiz}
                >
                  ↻ Ponovi isti kviz
                </button>

                <button
                  type="button"
                  className="quiz-secondary-button"
                  onClick={resetQuiz}
                >
                  ✦ Kreiraj novi kviz
                </button>
              </div>
            </>
          ) : (
            <div className="quiz-review">
              <span className="quiz-eyebrow">ANALIZA TVOJIH ODGOVORA</span>
              <h2>Pregled kviza</h2>

              <p className="quiz-result-description">
                Prođi kroz pitanja, uporedi svoje odgovore i ponovi ono što
                želiš bolje naučiti.
              </p>

              <div className="quiz-review-list">
                {quiz.questions.map((question, questionIndex) => {
                  const answer = userAnswers[questionIndex];
                  const correct = answer === question.correctAnswer;

                  return (
                    <article
                      className={`quiz-review-item ${
                        correct ? "review-correct" : "review-wrong"
                      }`}
                      key={questionIndex}
                    >
                      <div className="quiz-review-heading">
                        <strong>Pitanje {questionIndex + 1}</strong>
                        <span>{correct ? "✓ Tačno" : "× Netačno"}</span>
                      </div>

                      <h3>{question.question}</h3>

                      <div className="quiz-review-answers">
                        {question.options.map((option, optionIndex) => {
                          const isCorrect =
                            optionIndex === question.correctAnswer;
                          const isSelected = optionIndex === answer;

                          return (
                            <div
                              key={optionIndex}
                              className={`quiz-review-answer ${
                                isCorrect ? "correct" : ""
                              } ${isSelected && !isCorrect ? "wrong" : ""}`}
                            >
                              <span>
                                {String.fromCharCode(65 + optionIndex)}.
                              </span>
                              <span>{option}</span>
                              {isCorrect && <strong>Tačan odgovor</strong>}
                              {isSelected && !isCorrect && (
                                <strong>Tvoj odgovor</strong>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      <div className="quiz-review-explanation">
                        <strong>Objašnjenje</strong>
                        <p>
                          {question.explanation ||
                            "Za ovo pitanje nije dostupno dodatno objašnjenje."}
                        </p>
                      </div>
                    </article>
                  );
                })}
              </div>

              <div className="quiz-result-actions">
                <button
                  type="button"
                  className="quiz-generate-button"
                  onClick={retryQuiz}
                >
                  ↻ Ponovi isti kviz
                </button>

                <button
                  type="button"
                  className="quiz-secondary-button"
                  onClick={resetQuiz}
                >
                  ✦ Kreiraj novi kviz
                </button>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
