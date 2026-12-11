import { useEffect, useRef, useState } from "react";
import { supabase } from "./lib/supabase";
import "./materials.css";

export default function Materials({ session }) {
  const fileInputRef = useRef(null);

  const [materials, setMaterials] = useState([]);
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("");
  const [selectedFile, setSelectedFile] = useState(null);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (session?.user?.id) fetchMaterials();
  }, [session?.user?.id]);

  async function fetchMaterials() {
    setLoading(true);
    setError("");

    const { data, error: fetchError } = await supabase
      .from("materials")
      .select("*")
      .eq("user_id", session.user.id)
      .order("created_at", { ascending: false });

    if (fetchError) {
      setError("Nismo uspjeli učitati tvoju literaturu. Pokušaj ponovo.");
    } else {
      setMaterials(data || []);
    }

    setLoading(false);
  }

  function handleFileChange(event) {
    const file = event.target.files?.[0];
    setError("");
    setMessage("");

    if (!file) return;

    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      setError("Trenutno možeš dodati samo PDF dokumente.");
      event.target.value = "";
      return;
    }

    if (file.size > 20 * 1024 * 1024) {
      setError("Dokument je prevelik. Maksimalna veličina je 20 MB.");
      event.target.value = "";
      return;
    }

    setSelectedFile(file);

    if (!title.trim()) {
      setTitle(file.name.replace(/\.pdf$/i, ""));
    }
  }

  async function handleUpload(event) {
    event.preventDefault();
    setError("");
    setMessage("");

    if (!selectedFile) {
      setError("Prvo odaberi PDF dokument.");
      return;
    }

    if (!title.trim()) {
      setError("Unesi naziv dokumenta.");
      return;
    }

    setUploading(true);

    const safeName = selectedFile.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const filePath = `${session.user.id}/${crypto.randomUUID()}-${safeName}`;

    const { error: uploadError } = await supabase.storage
      .from("materials")
      .upload(filePath, selectedFile, {
        contentType: "application/pdf",
        upsert: false,
      });

    if (uploadError) {
      setError(`Dokument nije dodan: ${uploadError.message}`);
      setUploading(false);
      return;
    }

    const { data, error: insertError } = await supabase
      .from("materials")
      .insert({
        user_id: session.user.id,
        title: title.trim(),
        subject: subject.trim(),
        file_name: selectedFile.name,
        file_path: filePath,
        file_size: selectedFile.size,
        mime_type: "application/pdf",
      })
      .select()
      .single();

    if (insertError) {
      await supabase.storage.from("materials").remove([filePath]);
      setError(`Podaci nisu sačuvani: ${insertError.message}`);
      setUploading(false);
      return;
    }

    setMaterials((current) => [data, ...current]);
    setTitle("");
    setSubject("");
    setSelectedFile(null);

    if (fileInputRef.current) fileInputRef.current.value = "";

    setMessage("Literatura je uspješno dodana!");
    setUploading(false);
  }

  async function openMaterial(material) {
    setError("");

    const { data, error: urlError } = await supabase.storage
      .from("materials")
      .createSignedUrl(material.file_path, 60);

    if (urlError) {
      setError("Dokument trenutno nije moguće otvoriti.");
      return;
    }

    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  }

  async function deleteMaterial(material) {
    const confirmed = window.confirm(
      `Želiš li zaista obrisati "${material.title}"?`
    );

    if (!confirmed) return;

    setError("");
    const { error: storageError } = await supabase.storage
      .from("materials")
      .remove([material.file_path]);

    if (storageError) {
      setError("Dokument nije obrisan iz pohrane. Pokušaj ponovo.");
      return;
    }

    const { error: deleteError } = await supabase
      .from("materials")
      .delete()
      .eq("id", material.id)
      .eq("user_id", session.user.id);

    if (deleteError) {
      setError("Dokument je uklonjen iz pohrane, ali zapis nije obrisan.");
      fetchMaterials();
      return;
    }

    setMaterials((current) => current.filter((item) => item.id !== material.id));
    setMessage("Dokument je obrisan.");
  }

  function formatSize(bytes) {
    if (!bytes) return "PDF dokument";
    return bytes < 1024 * 1024
      ? `${(bytes / 1024).toFixed(0)} KB`
      : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function formatDate(date) {
    return new Date(date).toLocaleDateString("bs-BA", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  }

  const filteredMaterials = materials.filter((material) =>
    `${material.title} ${material.subject || ""}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  return (
    <div className="materials-page">
      <div className="materials-heading">
        <div>
          <span className="materials-eyebrow">TVOJA DIGITALNA BIBLIOTEKA</span>
          <h1>Moji materijali <span>✦</span></h1>
          <p>Jedno mjesto za sve tvoje skripte, bilješke i literaturu.</p>
        </div>

        <div className="materials-count">
          <span className="materials-count-icon">📚</span>
          <div>
            <strong>{materials.length}</strong>
            <small>{materials.length === 1 ? "dokument" : "dokumenata"}</small>
          </div>
        </div>
      </div>

      <section className="materials-upload-card">
        <div className="materials-upload-intro">
          <div className="materials-upload-icon">＋</div>
          <div>
            <h2>Dodaj novu literaturu</h2>
            <p>Sačuvaj materijale i imaj ih uvijek pri ruci.</p>
          </div>
        </div>

        <form onSubmit={handleUpload}>
          <div
            className={`materials-dropzone ${selectedFile ? "has-file" : ""}`}
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              const file = event.dataTransfer.files?.[0];
              if (file && fileInputRef.current) {
                const transfer = new DataTransfer();
                transfer.items.add(file);
                fileInputRef.current.files = transfer.files;
                fileInputRef.current.dispatchEvent(
                  new Event("change", { bubbles: true })
                );
              }
            }}
            role="button"
            tabIndex={0}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                fileInputRef.current?.click();
              }
            }}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,application/pdf"
              onChange={handleFileChange}
              hidden
            />

            <div className="materials-file-icon">
              {selectedFile ? "📄" : "☁"}
            </div>

            {selectedFile ? (
              <>
                <strong>{selectedFile.name}</strong>
                <span>{formatSize(selectedFile.size)} · Spremno za dodavanje</span>
              </>
            ) : (
              <>
                <strong>Prevuci dokument ovdje ili klikni za odabir</strong>
                <span>Podržan je PDF format · Maksimalno 20 MB</span>
              </>
            )}
          </div>

          <div className="materials-form-grid">
            <label>
              Naziv dokumenta
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Npr. Inženjerska matematika"
                maxLength={120}
              />
            </label>

            <label>
              Predmet
              <input
                value={subject}
                onChange={(event) => setSubject(event.target.value)}
                placeholder="Npr. Matematika"
                maxLength={80}
              />
            </label>
          </div>

          <button
            type="submit"
            className="materials-upload-button"
            disabled={uploading}
          >
            {uploading ? "Dodavanje u toku..." : "＋ Dodaj u biblioteku"}
          </button>
        </form>

        {error && <p className="materials-message error">{error}</p>}
        {message && <p className="materials-message success">{message}</p>}
      </section>

      <section className="materials-library">
        <div className="materials-library-heading">
          <div>
            <span className="materials-eyebrow">TVOJA KOLEKCIJA</span>
            <h2>Spremljena literatura</h2>
          </div>

          <div className="materials-search">
            <span>⌕</span>
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Pretraži materijale..."
            />
          </div>
        </div>

        {loading ? (
          <div className="materials-empty">
            <span>⏳</span>
            <h3>Učitavamo tvoju biblioteku...</h3>
          </div>
        ) : filteredMaterials.length === 0 ? (
          <div className="materials-empty">
            <span>📖</span>
            <h3>{search ? "Nema rezultata pretrage" : "Tvoja biblioteka je još prazna"}</h3>
            <p>
              {search
                ? "Pokušaj pretražiti neki drugi naziv ili predmet."
                : "Dodaj prvi PDF dokument i započni svoju kolekciju literature."}
            </p>
          </div>
        ) : (
          <div className="materials-grid">
            {filteredMaterials.map((material) => (
              <article className="material-card" key={material.id}>
                <div className="material-card-top">
                  <div className="material-pdf-icon">PDF</div>
                  <button
                    className="material-delete"
                    type="button"
                    onClick={() => deleteMaterial(material)}
                    aria-label={`Obriši ${material.title}`}
                    title="Obriši dokument"
                  >
                    ×
                  </button>
                </div>

                <h3>{material.title}</h3>
                <p className="material-subject">
                  {material.subject || "Bez naziva predmeta"}
                </p>

                <div className="material-meta">
                  <span>{formatSize(material.file_size)}</span>
                  <span>{formatDate(material.created_at)}</span>
                </div>

                <button
                  type="button"
                  className="material-open-button"
                  onClick={() => openMaterial(material)}
                >
                  Otvori dokument <span>↗</span>
                </button>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
