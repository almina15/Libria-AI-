
import { useState, useEffect } from "react";
import { supabase } from "./lib/supabase";
import "./App.css";
import Materials from "./materials";
import Kviz from "./Kviz";
import Kartice from "./Kartice";
import StudyRooms from "./StudyRooms";

const navigation = [
  { icon: "⌂", label: "Početna" },
  { icon: "✧", label: "AI tutor" },
  { icon: "▤", label: "Moji materijali" },
  { icon: "▧", label: "Kartice za učenje" },
  { icon: "☷", label: "Kvizovi" },
  { icon: "⌂", label: "Study Rooms" },
  { icon: "✿", label: "Izgled aplikacije" },
  { icon: "♡", label: "Account" },
];



const appThemes = [
  {
    id: "lavender",
    name: "Lavender Dreams",
    description: "Nježna lavanda i ljubičasti detalji.",
    colors: ["#F0EAFB", "#CBB8E9", "#9276D8", "#FAF9FD"],
    emoji: "💜",
  },
  {
    id: "rose",
    name: "Rosy Morning",
    description: "Topla puderasto roza i nježni tonovi.",
    colors: ["#FCECF2", "#F2C5D5", "#D58AA9", "#FFFAFC"],
    emoji: "🌸",
  },
  {
    id: "vanilla",
    name: "Vanilla Cloud",
    description: "Krem, bež i umirujuće nijanse.",
    colors: ["#F6F0E5", "#E7D5B5", "#B99568", "#FCFAF5"],
    emoji: "☁️",
  },
  {
    id: "dark",
    name: "Dark Academia",
    description: "Tamna, elegantna i književna atmosfera.",
    colors: ["#302B3B", "#51465F", "#B49A83", "#24212D"],
    emoji: "🕯️",
  },
  {
    id: "midnight",
    name: "Midnight Library",
    description: "Ponoćna ljubičasta i srebrni detalji.",
    colors: ["#211D2B", "#393044", "#82709A", "#17151F"],
    emoji: "🌙",
  },
  {
    id: "forest",
    name: "Enchanted Forest",
    description: "Duboka šumska zelena i mahovina.",
    colors: ["#19251F", "#293B30", "#789276", "#131C17"],
    emoji: "🌿",
  },
  {
    id: "espresso",
    name: "Espresso",
    description: "Tamna čokolada, kafa i karamela.",
    colors: ["#29201E", "#44312B", "#9C7258", "#1D1715"],
    emoji: "☕",
  },
  {
    id: "cosmic",
    name: "Cosmic Night",
    description: "Noćno nebo, zvijezde i indigo nijanse.",
    colors: ["#191B30", "#292D4A", "#7778B9", "#111322"],
    emoji: "✨",
  },
];



function AITutor() {
  const [language, setLanguage] = useState("Bosanski");
  const [material, setMaterial] = useState("Bez odabranog materijala");
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      text: "Zdravo! Ja sam Libria, tvoj AI asistent za učenje. 💜\n\nMožeš me pitati da ti objasnim neku lekciju, pojednostavim komplikovan pojam ili pomognem da se pripremiš za ispit. Od čega danas počinjemo?",
    },
  ]);

  async function sendMessage(event) {
    event.preventDefault();

    const trimmedQuestion = question.trim();
    if (!trimmedQuestion) return;

    setQuestion("");

    setMessages((previous) => [
      ...previous,
      { role: "user", text: trimmedQuestion },
      { role: "assistant", text: "Razmišljam... 💜" },
    ]);

    try {
      const response = await fetch("http://localhost:5000/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: trimmedQuestion,
          language,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Greška prilikom komunikacije s AI tutorom."
        );
      }

      setMessages((previous) => [
        ...previous.slice(0, -1),
        { role: "assistant", text: data.reply },
      ]);
    } catch (error) {
      console.error("Chat error:", error);

      setMessages((previous) => [
        ...previous.slice(0, -1),
        {
          role: "assistant",
          text: "Ups! Nisam uspjela dobiti odgovor. Provjeri da li backend radi i pokušaj ponovo. 💜",
        },
      ]);
    }
  }

  return (
    <div className="tutor-page">
      <div className="tutor-heading">
        <div>
          <p className="eyebrow">TVOJ LIČNI ASISTENT</p>
          <h2>
            AI tutor <span>✧</span>
          </h2>
          <p>Uči, istražuj i postavljaj pitanja bez straha.</p>
        </div>
        <div className="tutor-status">
          <span className="status-dot"></span>
          Spreman za razgovor
        </div>
      </div>

      <div className="tutor-layout">
        <section className="chat-panel">
          <div className="chat-header">
            <div className="tutor-avatar">✧</div>
            <div>
              <h3>Libria AI</h3>
              <p>Tvoj personalizirani AI tutor</p>
            </div>
            <div className="online-label">
              <span className="status-dot"></span>
              Online
            </div>
          </div>

          <div className="messages-area">
            <div className="date-divider">DANAŠNJI RAZGOVOR</div>

            {messages.map((message, index) => (
              <div className={`message-row ${message.role}`} key={index}>
                {message.role === "assistant" && (
                  <div className="message-avatar">✧</div>
                )}

                <div className="message-content">
                  <div className="message-name">
                    {message.role === "assistant" ? "Libria AI" : "Ti"}
                  </div>
                  <div className="message-bubble">
                    {message.text.split("\n").map((line, lineIndex) => (
                      <span key={lineIndex}>
                        {line}
                        {lineIndex !== message.text.split("\n").length - 1 && (
                          <br />
                        )}
                      </span>
                    ))}
                  </div>
                </div>

                {message.role === "user" && (
                  <div className="user-message-avatar">A</div>
                )}
              </div>
            ))}
          </div>

          <form className="chat-input-area" onSubmit={sendMessage}>
            <div className="input-tools">
              <span>✦</span>
              <span>Razgovor s Libria AI</span>
            </div>

            <div className="message-input-row">
              <input
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                placeholder="Napiši svoje pitanje..."
                aria-label="Napiši pitanje za AI tutora"
              />
              <button
                type="submit"
                className="send-button"
                disabled={!question.trim()}
                aria-label="Pošalji poruku"
              >
                ↑
              </button>
            </div>
            <p className="input-disclaimer">
              Libria AI može pogriješiti. Važne informacije provjeri u svojim
              materijalima.
            </p>
          </form>
        </section>

        <aside className="tutor-settings">
          <div className="settings-card">
            <div className="settings-title">
              <span>⚙</span>
              <h3>Postavke učenja</h3>
            </div>

            <label htmlFor="language-select">Jezik odgovora</label>
            <select
              id="language-select"
              value={language}
              onChange={(event) => setLanguage(event.target.value)}
            >
              <option>Bosanski</option>
              <option>English</option>
            </select>

            <div className="settings-divider"></div>

            <label htmlFor="material-select">Materijal za učenje</label>
            <select
              id="material-select"
              value={material}
              onChange={(event) => setMaterial(event.target.value)}
            >
              <option>Bez odabranog materijala</option>
              <option>Primjer: Elektrotehnika</option>
              <option>Primjer: Inženjerska matematika</option>
            </select>

            <p className="settings-hint">
              Kada učitaš svoje materijale, moći ćeš ih odabrati ovdje.
            </p>
          </div>

          <div className="tips-card">
            <div className="tips-icon">✿</div>
            <h3>Savjet za učenje</h3>
            <p>
              Ne moraš sve naučiti odjednom. Podijeli gradivo na manje cjeline
              i uči korak po korak.
            </p>
          </div>

          <div className="suggestions-card">
            <h3>Ne znaš šta pitati?</h3>
            <p>Isprobaj neki od ovih prijedloga:</p>
            {[
              "Objasni mi gradivo jednostavno.",
              "Napravi mi plan učenja.",
              "Postavi mi 5 pitanja za ponavljanje.",
            ].map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => setQuestion(suggestion)}
              >
                {suggestion} <span>→</span>
              </button>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}

function Account({ session, onLogout, onProfileUpdated }) {
  const [profile, setProfile] = useState({
    full_name: "",
    username: "",
    faculty: "",
    study_program: "",
    study_year: "",
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadProfile() {
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", session.user.id)
        .maybeSingle();

      if (cancelled) return;

      if (error) {
        setError(`Greška pri učitavanju: ${error.message}`);
      } else if (data) {
        setProfile({
          full_name: data.full_name || "",
          username: data.username || "",
          faculty: data.faculty || "",
          study_program: data.study_program || "",
          study_year: data.study_year || "",
        });

        onProfileUpdated?.({
          full_name: data.full_name || "",
          username: data.username || "",
        });
      }

      setLoading(false);
    }

    loadProfile();

    return () => {
      cancelled = true;
    };
  }, [session.user.id, onProfileUpdated]);

  function handleChange(event) {
    const { name, value } = event.target;

    setProfile((previous) => ({
      ...previous,
      [name]: value,
    }));

    setSuccess("");
    setError("");
  }

  async function handleSave(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const { error } = await supabase.from("profiles").upsert(
        {
          id: session.user.id,
          full_name: profile.full_name.trim(),
          username: profile.username.trim(),
          faculty: profile.faculty.trim(),
          study_program: profile.study_program.trim(),
          study_year: profile.study_year,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "id" }
      );

      if (error) throw error;

      onProfileUpdated?.({
        full_name: profile.full_name.trim(),
        username: profile.username.trim(),
      });

      setSuccess("Promjene su uspješno sačuvane! 💜");
    } catch (err) {
      console.error(err);
      setError(`Greška: ${err.message}`);
    } finally {
      setSaving(false);
    }
  }

  const initials = profile.full_name
    ? profile.full_name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0])
        .join("")
        .toUpperCase()
    : "L";

  if (loading) {
    return <div className="account-loading">Učitavam tvoj profil... 💜</div>;
  }

  return (
    <div className="account-page">
      <div className="account-heading">
        <div>
          <p className="eyebrow">TVOJ LIBRIA NALOG</p>
          <h2>
            Moj profil <span>✧</span>
          </h2>
          <p>Uredi svoje podatke i personaliziraj svoj profil.</p>
        </div>
      </div>

      <div className="account-profile-card">
        <div className="account-avatar">{initials}</div>
        <div>
          <h3>{profile.full_name || "Dobro došla u Libria AI!"}</h3>
          <p>{session.user.email}</p>
          <span className="account-member-label">✦ LIBRIA MEMBER</span>
        </div>
      </div>

      <form className="account-form" onSubmit={handleSave}>
        <div className="account-section-title">
          <span>♡</span>
          <div>
            <h3>Osnovne informacije</h3>
            <p>Podaci o tvom profilu i studiranju</p>
          </div>
        </div>

        <div className="account-fields">
          <div className="account-field">
            <label>Ime i prezime</label>
            <input
              name="full_name"
              value={profile.full_name}
              onChange={handleChange}
              placeholder="Unesi ime i prezime"
            />
          </div>

          <div className="account-field">
            <label>Korisničko ime</label>
            <input
              name="username"
              value={profile.username}
              onChange={handleChange}
              placeholder="@korisnickoime"
            />
          </div>

          <div className="account-field account-full-width">
            <label>Fakultet</label>
            <input
              name="faculty"
              value={profile.faculty}
              onChange={handleChange}
              placeholder="Naziv fakulteta"
            />
          </div>

          <div className="account-field">
            <label>Studijski program</label>
            <input
              name="study_program"
              value={profile.study_program}
              onChange={handleChange}
              placeholder="Npr. Softversko inženjerstvo"
            />
          </div>

          <div className="account-field">
            <label>Godina studija</label>
            <select
              name="study_year"
              value={profile.study_year}
              onChange={handleChange}
            >
              <option value="">Odaberi godinu</option>
              <option value="Prva godina">Prva godina</option>
              <option value="Druga godina">Druga godina</option>
              <option value="Treća godina">Treća godina</option>
              <option value="Četvrta godina">Četvrta godina</option>
              <option value="Peta godina">Peta godina</option>
            </select>
          </div>

          <div className="account-field account-full-width">
            <label>Email adresa</label>
            <input value={session.user.email || ""} disabled />
            <span className="account-field-hint">
              Email adresa povezana s tvojim nalogom.
            </span>
          </div>
        </div>

        {error && <p className="account-error">{error}</p>}
        {success && <p className="account-success">{success}</p>}

        <div className="account-form-footer">
          <button type="submit" className="account-save" disabled={saving}>
            {saving ? "Čuvanje..." : "♡ Sačuvaj promjene"}
          </button>
        </div>
      </form>

      <div className="account-security-card">
        <div>
          <h3>Postavke naloga</h3>
          <p>Odjavi se sa svog Libria naloga.</p>
        </div>
        <button type="button" onClick={onLogout}>
          Odjavi se ↗
        </button>
      </div>
    </div>
  );
}

function AuthScreen() {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);

    try {
      if (isLogin) {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });

        if (error) throw error;
      } else {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
        });

        if (error) throw error;

        if (!data.session) {
          setSuccess(
            "Registracija je uspješna! Provjeri e-mail i potvrdi svoj račun."
          );
        }
      }
    } catch (err) {
      setError(err.message || "Došlo je do greške. Pokušaj ponovo.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "linear-gradient(135deg, #f5f0ff, #fceefa)",
        padding: "24px",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "420px",
          background: "white",
          padding: "40px",
          borderRadius: "24px",
          boxShadow: "0 15px 50px rgba(100,70,130,0.12)",
        }}
      >
        <div
          style={{
            textAlign: "center",
            fontSize: "42px",
            color: "#9675c9",
            marginBottom: "8px",
          }}
        >
          ✧
        </div>

        <h1
          style={{
            textAlign: "center",
            color: "#514267",
            marginBottom: "8px",
          }}
        >
          Libria <span style={{ color: "#a78bd3" }}>AI</span>
        </h1>

        <p
          style={{
            textAlign: "center",
            color: "#8c8299",
            marginBottom: "28px",
          }}
        >
          Tvoj mali prostor za velike ideje.
        </p>

        <h2 style={{ color: "#514267", marginBottom: "8px" }}>
          {isLogin ? "Dobro nam došla nazad!" : "Kreiraj svoj račun"}
        </h2>

        <p style={{ color: "#8c8299", marginBottom: "24px" }}>
          {isLogin
            ? "Prijavi se i nastavi svoje učenje."
            : "Započni svoje putovanje uz Libria AI."}
        </p>

        <form onSubmit={handleSubmit}>
          <label
            style={{
              display: "block",
              marginBottom: "8px",
              color: "#514267",
            }}
          >
            E-mail adresa
          </label>

          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="ime@example.com"
            style={{
              width: "100%",
              padding: "13px",
              border: "1px solid #e5dced",
              borderRadius: "10px",
              marginBottom: "18px",
              boxSizing: "border-box",
            }}
          />

          <label
            style={{
              display: "block",
              marginBottom: "8px",
              color: "#514267",
            }}
          >
            Lozinka
          </label>

          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Najmanje 6 znakova"
            style={{
              width: "100%",
              padding: "13px",
              border: "1px solid #e5dced",
              borderRadius: "10px",
              marginBottom: "18px",
              boxSizing: "border-box",
            }}
          />

          {error && (
            <p style={{ color: "#c64b68", fontSize: "14px" }}>{error}</p>
          )}
          {success && (
            <p style={{ color: "#438b68", fontSize: "14px" }}>{success}</p>
          )}

          <button
            type="submit"
            disabled={loading}
            style={{
              width: "100%",
              padding: "14px",
              border: "none",
              borderRadius: "10px",
              background: "#9675c9",
              color: "white",
              fontSize: "15px",
              fontWeight: "600",
              cursor: "pointer",
              marginTop: "8px",
            }}
          >
            {loading ? "Samo trenutak..." : isLogin ? "Prijavi se" : "Registruj se"}
          </button>
        </form>

        <p
          style={{
            textAlign: "center",
            marginTop: "24px",
            color: "#8c8299",
            fontSize: "14px",
          }}
        >
          {isLogin ? "Još nemaš račun?" : "Već imaš račun?"}{" "}
          <button
            type="button"
            onClick={() => {
              setIsLogin(!isLogin);
              setError("");
              setSuccess("");
            }}
            style={{
              border: "none",
              background: "none",
              color: "#9675c9",
              fontWeight: "600",
              cursor: "pointer",
            }}
          >
            {isLogin ? "Registruj se" : "Prijavi se"}
          </button>
        </p>
      </div>
    </div>
  );
}

function ThemeSettings({ currentTheme, onThemeChange, saving }) {
  const selectedTheme =
    appThemes.find((theme) => theme.id === currentTheme) || appThemes[0];

  return (
    <div className="theme-settings-page">
      <div className="theme-settings-heading">
        <p className="eyebrow">PERSONALIZACIJA</p>
        <h2>
          Izgled tvoje Librije <span>✧</span>
        </h2>
        <p>
          Odaberi atmosferu u kojoj želiš učiti. Svoj izbor možeš promijeniti
          kad god poželiš.
        </p>
      </div>

      <div className="theme-preview-banner">
        <div>
          <span className="theme-preview-emoji">{selectedTheme.emoji}</span>
          <div>
            <p>TRENUTNO ODABRANA TEMA</p>
            <h3>{selectedTheme.name}</h3>
          </div>
        </div>
        <span className="theme-saved-label">
          {saving ? "Čuvanje..." : "✦ Tvoj prostor"}
        </span>
      </div>

      <div className="theme-settings-title">
        <h3>Dostupne teme</h3>
        <p>Izaberi onu koja ti najviše odgovara.</p>
      </div>

      <div className="app-themes-grid">
        {appThemes.map((theme) => (
          <button
            type="button"
            key={theme.id}
            className={`app-theme-card ${
              currentTheme === theme.id ? "selected" : ""
            }`}
            onClick={() => onThemeChange(theme.id)}
            disabled={saving}
          >
            <div
              className="app-theme-art"
              style={{
                "--preview-one": theme.colors[0],
                "--preview-two": theme.colors[1],
                "--preview-three": theme.colors[2],
                "--preview-four": theme.colors[3],
              }}
            >
              <div className="preview-sidebar">
                <span />
                <span />
                <span />
                <span />
              </div>
              <div className="preview-main">
                <div className="preview-top" />
                <div className="preview-welcome" />
                <div className="preview-cards">
                  <span />
                  <span />
                  <span />
                </div>
              </div>
              <span className="preview-decoration">{theme.emoji}</span>
            </div>

            <div className="app-theme-info">
              <div>
                <h4>{theme.name}</h4>
                <p>{theme.description}</p>
              </div>
              <span className="theme-check">
                {currentTheme === theme.id ? "✓" : "+"}
              </span>
            </div>

            <div className="theme-color-dots">
              {theme.colors.map((color) => (
                <span key={color} style={{ background: color }} />
              ))}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

function App() {
  const [activePage, setActivePage] = useState("Početna");
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [profile, setProfile] = useState({
    full_name: "",
    username: "",
  });

  const [appTheme, setAppTheme] = useState("lavender");
  const [themeLoading, setThemeLoading] = useState(true);
  const [themeSaving, setThemeSaving] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data, error }) => {
      if (error) console.error(error);
      setSession(data?.session ?? null);
      setAuthLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
    });

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadProfile() {
      if (!session?.user?.id) {
        setProfile({ full_name: "", username: "" });
        setAppTheme("lavender");
        setThemeLoading(false);
        return;
      }

      setThemeLoading(true);

      const { data, error } = await supabase
        .from("profiles")
        .select("full_name, username, app_theme")
        .eq("id", session.user.id)
        .maybeSingle();

      if (cancelled) return;

      if (error) {
        console.error("Profile loading error:", error);
        setThemeLoading(false);
        return;
      }

      setProfile({
        full_name: data?.full_name || "",
        username: data?.username || "",
      });

      const allowedThemes = appThemes.map((theme) => theme.id);
      const savedTheme = allowedThemes.includes(data?.app_theme)
        ? data.app_theme
        : "lavender";

      setAppTheme(savedTheme);
      setThemeLoading(false);
    }

    loadProfile();

    return () => {
      cancelled = true;
    };
  }, [session?.user?.id]);


async function handleThemeChange(newTheme) {
  if (!appThemes.some((theme) => theme.id === newTheme)) return;
  if (!session?.user?.id) return;

  const previousTheme = appTheme;

  setAppTheme(newTheme);
  setThemeSaving(true);

  try {
    const { data, error } = await supabase
      .from("profiles")
      .upsert(
        {
          id: session.user.id,
          app_theme: newTheme,
        },
        { onConflict: "id" }
      )
      .select("app_theme")
      .single();

    if (error) throw error;

    if (data?.app_theme !== newTheme) {
      throw new Error("Supabase nije potvrdio odabranu temu.");
    }

    console.log("Tema uspješno sačuvana:", data.app_theme);
  } catch (error) {
    console.error("Greška pri čuvanju teme:", error);
    setAppTheme(previousTheme);
    alert(`Tema nije sačuvana: ${error.message}`);
  } finally {
    setThemeSaving(false);
  }
}


  async function handleLogout() {
    const { error } = await supabase.auth.signOut();
    if (error) console.error(error);
  }

  const initials = profile.full_name
    ? profile.full_name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0])
        .join("")
        .toUpperCase()
    : "L";

  if (authLoading) {
    return <div>Učitavam Libria AI...</div>;
  }

  if (!session) {
    return <AuthScreen />;
  }

  return (
    <div className="app" data-theme={appTheme}>
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">L</div>
          <div>
            <h1>
              Libria<span> AI</span>
            </h1>
            <p>Your personal learning space</p>
          </div>
        </div>

        <div className="sidebar-label">MENI</div>

        <nav className="navigation">
          {navigation.map((item) => (
            <button
              key={item.label}
              className={`nav-item ${
                activePage === item.label ? "active" : ""
              }`}
              onClick={() => setActivePage(item.label)}
            >
              <span className="nav-icon">{item.icon}</span>
              {item.label}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="upgrade-card">
            <div className="upgrade-icon">✦</div>
            <h3>Uči svojim tempom</h3>
            <p>Svaki dan je nova prilika za napredak.</p>
          </div>

          <button
            className="profile-button"
            onClick={() => setActivePage("Account")}
          >
            <div className="avatar">{initials}</div>
            <div className="profile-info">
              <strong>{profile.full_name || session.user.email}</strong>
              <span>
                {profile.username ? `@${profile.username}` : "Moj profil"}
              </span>
            </div>
            <span className="profile-more">↗</span>
          </button>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumb">
            Moj prostor <span>/</span> {activePage}
          </div>

          <div className="topbar-actions">
            <div className="token-display">✦ 120 tokena</div>
            <button className="notification-button" type="button">
              ♧
            </button>
            <button
              type="button"
              className="avatar small-avatar navbar-profile-button"
              onClick={() => setActivePage("Account")}
              title="Otvori moj profil"
              aria-label="Otvori moj profil"
            >
              {initials}
            </button>
          </div>
        </header>

        <div className="page-content">
          {activePage === "Početna" ? (
            <>
              <section className="welcome-section">
                <div>
                  <p className="eyebrow">TVOJ PROSTOR ZA UČENJE</p>
                  <h2>
                    Dobro došla u Libria! <span>✦</span>
                  </h2>
                  <p className="welcome-description">
                    Svaki mali korak vodi te bliže velikom znanju. Hajde da
                    danas naučimo nešto novo!
                  </p>
                </div>
                <div className="welcome-decoration">✿</div>
              </section>

              <section className="stats-grid">
                <div className="stat-card">
                  <div className="stat-icon lavender">◷</div>
                  <div>
                    <p>Vrijeme učenja</p>
                    <h3>0h 45min</h3>
                    <span>Ove sedmice</span>
                  </div>
                </div>

                <div className="stat-card">
                  <div className="stat-icon pink">✧</div>
                  <div>
                    <p>Završene lekcije</p>
                    <h3>8</h3>
                    <span>Ukupno</span>
                  </div>
                </div>

                <div className="stat-card">
                  <div className="stat-icon peach">♧</div>
                  <div>
                    <p>Trenutni niz</p>
                    <h3>3 dana</h3>
                    <span>Samo nastavi!</span>
                  </div>
                </div>
              </section>

              <section className="section-heading">
                <div>
                  <h2>Šta ćemo danas učiti?</h2>
                  <p>Odaberi alat koji ti je trenutno potreban.</p>
                </div>
              </section>

              <section className="quick-actions">
                <button
                  className="action-card ai-card"
                  onClick={() => setActivePage("AI tutor")}
                >
                  <div className="action-icon">✧</div>
                  <h3>AI tutor</h3>
                  <p>
                    Postavi pitanje i nauči nešto novo uz svog AI asistenta.
                  </p>
                  <span className="action-link">Započni razgovor →</span>
                </button>

                <button
                  className="action-card material-card"
                  onClick={() => setActivePage("Moji materijali")}
                >
                  <div className="action-icon">▤</div>
                  <h3>Moji materijali</h3>
                  <p>
                    Organizuj skripte, knjige i prezentacije na jednom mjestu.
                  </p>
                  <span className="action-link">Otvori materijale →</span>
                </button>

                <button
                  className="action-card quiz-card"
                  onClick={() => setActivePage("Kvizovi")}
                >
                  <div className="action-icon">☷</div>
                  <h3>Testiraj znanje</h3>
                  <p>Provjeri koliko dobro poznaješ gradivo.</p>
                  <span className="action-link">Riješi kviz →</span>
                </button>
              </section>

              <section className="bottom-grid">
                <div className="content-panel">
                  <div className="panel-heading">
                    <div>
                      <h2>Nedavni materijali</h2>
                      <p>Nastavi tamo gdje si stala.</p>
                    </div>
                    <button onClick={() => setActivePage("Moji materijali")}>
                      Pogledaj sve →
                    </button>
                  </div>

                  <div className="empty-state">
                    <div className="empty-icon">▤</div>
                    <h3>Još nema materijala</h3>
                    <p>
                      Učitaj svoju prvu skriptu i započni učenje uz Libria AI.
                    </p>
                    <button
                      className="primary-button"
                      onClick={() => setActivePage("Moji materijali")}
                    >
                      + Dodaj materijal
                    </button>
                  </div>
                </div>

                <div className="pet-panel">
                  <div className="pet-sparkle">✦</div>
                  <p className="eyebrow">TVOJ SAPUTNIK</p>
                  <div className="pet-illustration">🐰</div>
                  <h2>Tvoj ljubimac</h2>
                  <p>
                    Tek se upoznajemo! Uči i skupljaj tokene za svog ljubimca.
                  </p>
                  <div className="pet-level">NIVO 1 · POČETNIK</div>
                </div>
              </section>
            </>
          ) : activePage === "AI tutor" ? (
            <AITutor />
          ) : activePage === "Moji materijali" ? (
            <Materials session={session} />
          ) : activePage === "Kvizovi" ? (
            <Kviz session={session} />
          ) : activePage === "Kartice za učenje" ? (
            <Kartice session={session} />
          ) : activePage === "Study Rooms" ? (
            <StudyRooms session={session} onNavigate={setActivePage} />
          ) : activePage === "Izgled aplikacije" ? (
            <ThemeSettings
              currentTheme={appTheme}
              onThemeChange={handleThemeChange}
              saving={themeSaving || themeLoading}
            />
          ) : activePage === "Account" ? (
            <Account
              session={session}
              onLogout={handleLogout}
              onProfileUpdated={setProfile}
            />
          ) : (
            <section className="coming-soon">
              <div className="coming-icon">✧</div>
              <p className="eyebrow">LIBRIA AI</p>
              <h2>{activePage}</h2>
              <p>
                Ovaj dio aplikacije ćemo zajedno izgraditi u narednim koracima.
              </p>
              <button
                className="primary-button"
                onClick={() => setActivePage("Početna")}
              >
                ← Nazad na početnu
              </button>
            </section>
          )}
        </div>
      </main>
    </div>
  );
}

export default App;
