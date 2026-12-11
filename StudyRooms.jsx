import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "./lib/supabase";
import "./StudyRooms.css";
import roomArtwork from "./assets/dark-academia-room.jpg";

const themes = {
  lavender: { name: "Lavender Dreams", background: "#eee8fa", wall: "#e9e0f4", floor: "#c9b6ad", accent: "#9276d8", emoji: "💜" },
  rose: { name: "Rosy Morning", background: "#f9e8ee", wall: "#f5dfe7", floor: "#d7b8ae", accent: "#d58aa9", emoji: "🌷" },
  vanilla: { name: "Vanilla Cloud", background: "#fbf0df", wall: "#f6ead8", floor: "#d5c0a6", accent: "#bd986b", emoji: "☁️" },
  strawberry: { name: "Strawberry Milk", background: "#f9e1e8", wall: "#f6dce4", floor: "#d8b4b3", accent: "#d77f9c", emoji: "🍓" },
};

const timerModes = {
  work: { label: "Fokus", duration: 1500, emoji: "📚" },
  short_break: { label: "Kratka pauza", duration: 300, emoji: "☕" },
  long_break: { label: "Duga pauza", duration: 900, emoji: "🌸" },
};

const shopItems = [
  { id: "plant", name: "Mala biljka", emoji: "🪴", price: 20, description: "Malo zelenila za tvoj kutak." },
  { id: "lamp", name: "Stona lampa", emoji: "🛋️", price: 25, description: "Toplo svjetlo za večernje učenje." },
  { id: "teddy", name: "Plišana igračka", emoji: "🧸", price: 35, description: "Slatko društvo na polici." },
  { id: "books", name: "Knjige", emoji: "📚", price: 30, description: "Još jedna polica puna ideja." },
];

const pets = [
  { id: "bunny", emoji: "🐰", name: "Zeko" },
  { id: "cat", emoji: "🐱", name: "Maca" },
  { id: "bear", emoji: "🐻", name: "Medo" },
  { id: "fox", emoji: "🦊", name: "Lija" },
];

function formatTime(totalSeconds) {
  const safe = Math.max(0, totalSeconds);
  return `${String(Math.floor(safe / 60)).padStart(2, "0")}:${String(safe % 60).padStart(2, "0")}`;
}

function readDecor(value) {
  if (!value) return {};
  if (typeof value === "string") {
    try { return JSON.parse(value) || {}; } catch { return {}; }
  }
  return typeof value === "object" ? value : {};
}

export default function StudyRooms({ session, onNavigate }) {
  const userId = session?.user?.id;
  const [rooms, setRooms] = useState([]);
  const [selectedRoom, setSelectedRoom] = useState(null);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [roomName, setRoomName] = useState("");
  const [description, setDescription] = useState("");
  const [balance, setBalance] = useState(0);
  const [error, setError] = useState("");
  const [sessionId, setSessionId] = useState(null);
  const [timerMode, setTimerMode] = useState(null);
  const [timerLabel, setTimerLabel] = useState("");
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [timerDuration, setTimerDuration] = useState(0);
  const [running, setRunning] = useState(false);
  const [timerBusy, setTimerBusy] = useState(false);
  const [timerMessage, setTimerMessage] = useState("");
  const [clockOpen, setClockOpen] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const [customMinutes, setCustomMinutes] = useState(40);
  const [fullscreen, setFullscreen] = useState(false);
  const [savingDecor, setSavingDecor] = useState(false);

  const finishingRef = useRef(false);
  const timerRef = useRef({ secondsLeft: 0, sessionId: null });

  const decor = readDecor(selectedRoom?.decor);
  const ownedItems = Array.isArray(decor.items) ? decor.items : [];
  const activePet = pets.find((pet) => pet.id === decor.pet) || pets[0];
  const theme = themes[selectedRoom?.theme] || themes.lavender;

  useEffect(() => {
    if (!userId) return undefined;
    let cancelled = false;

    async function fetchData() {
      const [roomsResult, walletResult] = await Promise.all([
        supabase.from("study_rooms").select("*").eq("user_id", userId).order("created_at", { ascending: false }),
        supabase.from("token_wallets").select("balance").eq("user_id", userId).maybeSingle(),
      ]);
      if (cancelled) return;
      if (roomsResult.error) setError(roomsResult.error.message);
      else setRooms(roomsResult.data || []);
      if (walletResult.error) setError(walletResult.error.message);
      else setBalance(walletResult.data?.balance ?? 0);
      setLoading(false);
    }

    fetchData();
    return () => { cancelled = true; };
  }, [userId]);

  async function createRoom(event) {
    event.preventDefault();
    if (!roomName.trim() || !userId) return;
    setCreating(true);
    setError("");
    const { data, error: insertError } = await supabase.from("study_rooms").insert({
      user_id: userId, name: roomName.trim(), description: description.trim(), theme: "lavender", decor: {},
    }).select().single();
    if (insertError) setError(insertError.message);
    else {
      setRooms((previous) => [data, ...previous]);
      setSelectedRoom(data);
      setRoomName("");
      setDescription("");
    }
    setCreating(false);
  }

  async function persistRoomChanges(changes) {
    if (!selectedRoom) return false;
    setSavingDecor(true);
    setError("");
    const { data, error: updateError } = await supabase.from("study_rooms")
      .update({ ...changes, updated_at: new Date().toISOString() })
      .eq("id", selectedRoom.id).eq("user_id", userId).select().single();
    if (updateError) {
      setError(updateError.message);
      setSavingDecor(false);
      return false;
    }
    setSelectedRoom(data);
    setRooms((previous) => previous.map((room) => room.id === data.id ? data : room));
    setSavingDecor(false);
    return true;
  }

  async function updateTheme(key) {
    if (!selectedRoom || !themes[key]) return;
    await persistRoomChanges({ theme: key });
  }

  async function updateDecor(nextDecor) {
    await persistRoomChanges({ decor: nextDecor });
  }

  async function buyItem(item) {
    if (ownedItems.includes(item.id)) return;
    if (balance < item.price) {
      setError(`Treba ti još ${item.price - balance} tokena za ovu dekoraciju.`);
      return;
    }
    setError("");
    const { error: purchaseError } = await supabase.rpc("buy_study_shop_item", { p_item_id: item.id });
    if (purchaseError) {
      setError(`Kupovina nije uspjela: ${purchaseError.message}`);
      return;
    }
    const { data: wallet, error: walletError } = await supabase.from("token_wallets")
      .select("balance").eq("user_id", userId).maybeSingle();
    if (!walletError) setBalance(wallet?.balance ?? Math.max(0, balance - item.price));
    await updateDecor({ ...decor, items: [...ownedItems, item.id] });
  }

  async function deleteRoom(roomId) {
    if (!window.confirm("Želiš li zaista obrisati ovu sobu?")) return;
    if (sessionId) {
      setError("Završi trenutnu sesiju prije brisanja sobe.");
      return;
    }
    const { error: deleteError } = await supabase.from("study_rooms").delete()
      .eq("id", roomId).eq("user_id", userId);
    if (deleteError) setError(deleteError.message);
    else {
      setRooms((previous) => previous.filter((room) => room.id !== roomId));
      if (selectedRoom?.id === roomId) setSelectedRoom(null);
    }
  }

  const finishTimer = useCallback(async () => {
    const currentSessionId = timerRef.current.sessionId;
    if (!currentSessionId || finishingRef.current) return;
    finishingRef.current = true;
    setTimerBusy(true);
    setRunning(false);
    try {
      const { data, error: finishError } = await supabase.rpc("finish_study_session", { p_session_id: currentSessionId });
      if (finishError) throw finishError;
      const result = Array.isArray(data) ? data[0] : data;
      const earned = Number(result?.tokens_earned ?? 0);
      if (result?.token_balance !== undefined) setBalance(Number(result.token_balance));
      setTimerMessage(earned > 0
        ? `Bravo! Završila si fokus sesiju i osvojila ${earned} tokena! ✨`
        : "Pauza je završena. Vrijeme je za nastavak! 🌸");
      timerRef.current = { secondsLeft: 0, sessionId: null };
      setSessionId(null);
      setTimerMode(null);
      setTimerLabel("");
      setSecondsLeft(0);
      setTimerDuration(0);
      setRunning(false);
    } catch (err) {
      console.error("Pomodoro finish error:", err);
      setError(`Greška pri završetku sesije: ${err.message}`);
      finishingRef.current = false;
    } finally {
      setTimerBusy(false);
    }
  }, []);

  async function startTimer(mode, durationOverride) {
    if (!selectedRoom || timerBusy || sessionId) return;
    const base = timerModes[mode];
    if (!base) return;
    const duration = durationOverride || base.duration;
    setTimerBusy(true);
    setError("");
    setTimerMessage("");
    try {
      const { data, error: startError } = await supabase.rpc("start_study_session", {
        p_room_id: selectedRoom.id,
        p_mode: mode,
        p_duration_seconds: duration,
      });
      if (startError) throw startError;
      finishingRef.current = false;
      timerRef.current = { secondsLeft: duration, sessionId: data };
      setSessionId(data);
      setTimerMode(mode);
      setTimerLabel(durationOverride ? `Fokus · ${Math.round(duration / 60)} min` : base.label);
      setSecondsLeft(duration);
      setTimerDuration(duration);
      setRunning(true);
      setClockOpen(false);
    } catch (err) {
      console.error("Pomodoro start error:", err);
      setError(`Nije moguće pokrenuti tajmer: ${err.message}`);
    } finally {
      setTimerBusy(false);
    }
  }

  useEffect(() => {
    if (!running) return undefined;
    const interval = window.setInterval(() => {
      const remaining = timerRef.current.secondsLeft;
      if (remaining <= 1) {
        timerRef.current.secondsLeft = 0;
        setSecondsLeft(0);
        setRunning(false);
        window.clearInterval(interval);
        finishTimer();
        return;
      }
      const next = remaining - 1;
      timerRef.current.secondsLeft = next;
      setSecondsLeft(next);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [running, finishTimer]);

  function pauseTimer() { setRunning(false); }
  function resumeTimer() {
    if (sessionId && secondsLeft > 0 && !timerBusy) setRunning(true);
  }

  function leaveRoom() {
    if (sessionId) {
      setError("Završi trenutnu sesiju prije izlaska iz sobe.");
      return;
    }
    setFullscreen(false);
    setSelectedRoom(null);
    setError("");
    setTimerMessage("");
    setClockOpen(false);
    setShopOpen(false);
  }

  if (!userId) return <div className="rooms-loading">Prijavi se kako bi koristila svoje Study Rooms. 💜</div>;
  if (loading) return <div className="rooms-loading">Pripremamo tvoje sobe... ✨</div>;

  if (selectedRoom) {
    const activeMode = timerMode ? (timerModes[timerMode]?.label || timerLabel) : "Spremna za fokus";
    const progress = timerDuration > 0
      ? Math.min(100, Math.max(0, ((timerDuration - secondsLeft) / timerDuration) * 100))
      : 0;

    return (
      <main className={`rooms-page room-is-open ${fullscreen ? "room-fullscreen" : ""}`}
        style={{ "--room-bg": theme.background, "--room-wall": theme.wall, "--room-floor": theme.floor, "--room-accent": theme.accent }}>
        <div className="room-open-toolbar">
          <button className="room-back-button" onClick={leaveRoom}>← Sve sobe</button>
          <div className="room-toolbar-title">{selectedRoom.name}</div>
          <div className="room-toolbar-actions">
            <span className="room-token-pill">✦ {balance}</span>
            <button className="room-icon-button" onClick={() => setFullscreen((value) => !value)} title={fullscreen ? "Vrati prikaz" : "Prikaži preko cijelog ekrana"}>
              {fullscreen ? "↙" : "⛶"}
            </button>
          </div>
        </div>

        <section className="immersive-room">
          <div className="room-atmosphere" />
          <div className="room-room-heading">
            <div>
              <span className="room-kicker">YOUR LITTLE CORNER ✦</span>
              <h1>{selectedRoom.name}</h1>
              <p>{selectedRoom.description || "Tvoj mali prostor za fokus, ideje i male pobjede."}</p>
            </div>
            <div className="room-heading-note">take a breath. you got this ♡</div>
          </div>

          <div className="room-interior room-interior-artwork">
            <img className="room-artwork-image" src={roomArtwork} alt="Izometrijska Libria AI soba za učenje" draggable="false" />
            <div className="room-artwork-vignette" aria-hidden="true" />

            <button className="art-hotspot hotspot-laptop" onClick={() => onNavigate?.("AI tutor")} title="Otvori AI tutora" aria-label="Otvori AI tutora">
              <span>✧</span><small>AI tutor</small>
            </button>
            <button className="art-hotspot hotspot-clock" onClick={() => setClockOpen(true)} title="Otvori Pomodoro sat" aria-label="Otvori Pomodoro sat">
              <span>{sessionId ? formatTime(secondsLeft) : "25:00"}</span><small>{sessionId ? "U TOKU" : "POMODORO"}</small>
            </button>
            <button className="art-hotspot hotspot-books" onClick={() => onNavigate?.("Moji materijali")} title="Otvori materijale" aria-label="Otvori materijale">
              <span>▤</span><small>Materijali</small>
            </button>
            <button className="art-hotspot hotspot-shelf" onClick={() => setShopOpen(true)} title="Uredi sobu" aria-label="Uredi sobu">
              <span>✿</span><small>Dekoracije</small>
            </button>
            <button className="art-hotspot hotspot-pet" onClick={() => setShopOpen(true)} title="Promijeni ljubimca" aria-label="Promijeni ljubimca">
              <span>{activePet.emoji}</span><small>{activePet.name}</small>
            </button>
            <div className="art-room-caption">Tvoj mali kutak za velike ideje ♡</div>
          </div>

          <div className="room-bottom-bar">
            <div className="room-bottom-left">
              <span className="room-bottom-pet">{activePet.emoji}</span>
              <div><strong>{activePet.name} je uz tebe!</strong><small>Svaki mali korak se računa.</small></div>
            </div>
            <div className="room-bottom-actions">
              <button onClick={() => setShopOpen(true)}>✿ Uredi sobu</button>
              <button onClick={() => onNavigate?.("Moji materijali")}>▤ Materijali</button>
              <button onClick={() => onNavigate?.("AI tutor")}>✧ AI tutor</button>
            </div>
          </div>
          {timerMessage && <div className="room-toast">{timerMessage}</div>}
          {error && <p className="rooms-error room-inline-error">{error}</p>}
          {savingDecor && <span className="room-saving">Čuvam promjene...</span>}
          <div className="room-delete-row"><button onClick={() => deleteRoom(selectedRoom.id)} disabled={Boolean(sessionId)}>Obriši ovu sobu</button></div>
        </section>

        {clockOpen && (
          <div className="room-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setClockOpen(false); }}>
            <section className="room-modal clock-modal">
              <button className="modal-close" onClick={() => setClockOpen(false)}>×</button>
              <div className="modal-icon">⏰</div>
              <span className="room-kicker">YOUR FOCUS MOMENT</span>
              <h2>Vrijeme za sebe</h2>
              {sessionId ? (
                <>
                  <div className="modal-live-time">{formatTime(secondsLeft)}</div>
                  <p className="modal-subtitle">{timerLabel || activeMode} · {running ? "Tajmer je aktivan" : "Tajmer je pauziran"}</p>
                  <div className="clock-modal-actions">
                    {running ? <button className="room-main-action" onClick={pauseTimer}>Ⅱ Pauziraj</button> : <button className="room-main-action" onClick={resumeTimer} disabled={secondsLeft === 0 || timerBusy}>▶ Nastavi</button>}
                    <button className="room-soft-action" onClick={finishTimer} disabled={timerBusy || secondsLeft > 0}>{timerBusy ? "Završavanje..." : "Završi sesiju"}</button>
                  </div>
                  <div className="room-progress-track"><span style={{ width: `${progress}%` }} /></div>
                </>
              ) : (
                <>
                  <p className="modal-subtitle">Odaberi ritam koji ti danas odgovara.</p>
                  <div className="clock-presets">
                    {Object.entries(timerModes).map(([key, mode]) => (
                      <button key={key} className="clock-preset" onClick={() => startTimer(key)}>
                        <span>{mode.emoji}</span><strong>{mode.label}</strong><small>{Math.round(mode.duration / 60)} minuta</small>
                      </button>
                    ))}
                  </div>
                  <div className="custom-timer">
                    <label htmlFor="custom-minutes">Vlastito trajanje fokusa</label>
                    <div><input id="custom-minutes" type="number" min="1" max="180" value={customMinutes} onChange={(event) => setCustomMinutes(Math.max(1, Math.min(180, Number(event.target.value) || 1)))} /><span>min</span><button onClick={() => startTimer("work", customMinutes * 60)} disabled={timerBusy}>Pokreni fokus</button></div>
                  </div>
                </>
              )}
              {timerMessage && <p className="pomodoro-success">{timerMessage}</p>}
            </section>
          </div>
        )}

        {shopOpen && (
          <div className="room-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setShopOpen(false); }}>
            <section className="room-modal shop-modal">
              <button className="modal-close" onClick={() => setShopOpen(false)}>×</button>
              <div className="shop-modal-heading"><div><span className="room-kicker">MAKE IT YOURS</span><h2>Uredi svoj kutak</h2><p>Male stvari koje tvoju sobu čine baš tvojom.</p></div><span className="room-token-pill">✦ {balance} tokena</span></div>
              <h3 className="custom-section-title">Atmosfera sobe</h3>
              <div className="theme-picker">
                {Object.entries(themes).map(([key, item]) => <button key={key} className={selectedRoom.theme === key ? "selected" : ""} onClick={() => updateTheme(key)} style={{ "--swatch": item.background }}><span>{item.emoji}</span><small>{item.name}</small></button>)}
              </div>
              <h3 className="custom-section-title">Dekoracije</h3>
              <div className="shop-grid">
                {shopItems.map((item) => {
                  const owned = ownedItems.includes(item.id);
                  return <article className="shop-item" key={item.id}><div className="shop-item-art">{item.emoji}</div><strong>{item.name}</strong><p>{item.description}</p><button disabled={owned || savingDecor} onClick={() => buyItem(item)}>{owned ? "✓ Kupljeno" : `✦ ${item.price} tokena`}</button></article>;
                })}
              </div>
              <h3 className="custom-section-title">Tvoj mali saputnik</h3>
              <div className="pet-picker">{pets.map((pet) => <button key={pet.id} className={activePet.id === pet.id ? "selected" : ""} onClick={() => updateDecor({ ...decor, pet: pet.id })}><span>{pet.emoji}</span><small>{pet.name}</small></button>)}</div>
              <p className="shop-note">Izgled sobe se automatski čuva na tvom nalogu. ♡</p>
            </section>
          </div>
        )}
      </main>
    );
  }

  return (
    <main className="rooms-page">
      <header className="rooms-heading">
        <div><span className="rooms-eyebrow">YOUR PERSONAL STUDY SPACE ✦</span><h1>Study <span>Rooms</span></h1><p>Svaka velika ideja zaslužuje svoj mali prostor.</p></div>
        <div className="rooms-wallet">✦ {balance} tokena</div>
      </header>
      {error && <p className="rooms-error">{error}</p>}
      <section className="rooms-create-card">
        <div className="create-illustration">🏡</div>
        <div className="create-content"><h2>Napravi svoj kutak</h2><p>Kreiraj posebnu sobu za svaki predmet, projekat ili cilj.</p>
          <form onSubmit={createRoom} className="room-create-form">
            <input value={roomName} onChange={(event) => setRoomName(event.target.value)} placeholder="Naziv sobe, npr. Inženjerska matematika" maxLength={60} required />
            <input value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Kratki opis (opcionalno)" maxLength={120} />
            <button disabled={creating || !roomName.trim()}>{creating ? "Kreiranje..." : "+ Kreiraj sobu"}</button>
          </form>
        </div>
      </section>
      <div className="rooms-section-title"><div><h2>Moje sobe ♡</h2><p>Tvoj mali svijet za učenje.</p></div><span>{rooms.length} {rooms.length === 1 ? "soba" : "soba"}</span></div>
      {rooms.length === 0 ? <section className="rooms-empty"><div>🌸</div><h3>Još nemaš nijednu sobu</h3><p>Kreiraj prvu sobu i pretvori učenje u svoj mali ritual.</p></section> : (
        <section className="rooms-grid">
          {rooms.map((room) => {
            const roomTheme = themes[room.theme] || themes.lavender;
            return <button className="room-tile" key={room.id} style={{ "--room-bg": roomTheme.background, "--room-accent": roomTheme.accent }} onClick={() => { setSelectedRoom(room); setError(""); }}>
              <div className="room-tile-art"><div className="tile-window" /><span className="tile-plant">🪴</span><span className="tile-desk">💻 📚</span><span className="tile-theme">{roomTheme.emoji}</span></div>
              <div className="room-tile-info"><h3>{room.name}</h3><p>{room.description || "Tvoj cozy kutak za učenje."}</p><span>Uđi u sobu →</span></div>
            </button>;
          })}
        </section>
      )}
    </main>
  );
}
