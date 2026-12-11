
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { GoogleGenAI } from "@google/genai";

dotenv.config();

const app = express();
const PORT = 5000;

if (!process.env.GEMINI_API_KEY) {
  console.error("GREŠKA: GEMINI_API_KEY nije pronađen u .env fajlu.");
  process.exit(1);
}

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY
});

const MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";

app.use(cors({
  origin: "http://localhost:5173"
}));

app.use(express.json({ limit: "2mb" }));

app.get("/", (req, res) => {
  res.send("Libria AI backend is running!");
});

app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    message: "Libria AI server radi uspješno!",
    model: MODEL
  });
});

// Gemini request with automatic retry
async function generateAIResponse(prompt) {
  const maxAttempts = 4;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: MODEL,
        contents: prompt
      });

      return response.text;

    } catch (error) {
      const status = Number(error.status);

      console.error(
        `Gemini pokušaj ${attempt}/${maxAttempts} nije uspio. Status: ${status}`
      );

      const temporaryError = [429, 500, 502, 503, 504].includes(status);

      if (!temporaryError || attempt === maxAttempts) {
        throw error;
      }

      const delay = 1000 * Math.pow(2, attempt - 1);

      console.log(`Ponovni pokušaj za ${delay / 1000} sekundi...`);

      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
}

// Izdvajanje JSON-a iz Gemini odgovora
function parseAIJson(response) {
  if (!response) {
    throw new Error("Gemini je vratio prazan odgovor.");
  }

  const cleaned = response
    .replace(/```json/gi, "")
    .replace(/```/g, "")
    .trim();

  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");

  if (start === -1 || end === -1) {
    throw new Error("AI odgovor nije u ispravnom JSON formatu.");
  }

  return JSON.parse(cleaned.substring(start, end + 1));
}

// Provjera generisanih pitanja za kviz
function validateQuiz(quiz, expectedCount) {
  if (!quiz || !Array.isArray(quiz.questions)) {
    return false;
  }

  if (quiz.questions.length !== expectedCount) {
    return false;
  }

  return quiz.questions.every(question => {
    return (
      typeof question.question === "string" &&
      question.question.trim().length > 0 &&
      Array.isArray(question.options) &&
      question.options.length === 4 &&
      question.options.every(
        option => typeof option === "string" && option.trim().length > 0
      ) &&
      Number.isInteger(question.correctAnswer) &&
      question.correctAnswer >= 0 &&
      question.correctAnswer <= 3 &&
      typeof question.explanation === "string" &&
      question.explanation.trim().length > 0
    );
  });
}

// Provjera generisanih kartica
function validateFlashcards(data, expectedCount) {
  if (!data || !Array.isArray(data.cards)) {
    return false;
  }

  if (data.cards.length !== expectedCount) {
    return false;
  }

  return data.cards.every(card => {
    return (
      typeof card.question === "string" &&
      card.question.trim().length > 0 &&
      typeof card.answer === "string" &&
      card.answer.trim().length > 0
    );
  });
}

// AI Tutor
app.post("/api/chat", async (req, res) => {
  try {
    const { message, language = "Bosanski" } = req.body;

    if (!message || typeof message !== "string" || !message.trim()) {
      return res.status(400).json({
        success: false,
        message: "Poruka ne može biti prazna."
      });
    }

    const prompt = `
      Ti si Libria AI, prijateljski i strpljiv AI tutor.

      Pomažeš učenicima i studentima da razumiju gradivo.
      Objašnjavaš jasno, jednostavno i korak po korak.
      Koristi primjere kada su korisni.
      Odgovaraj isključivo na jeziku: ${language}.

      Pitanje korisnika:
      ${message.trim()}
    `;

    const reply = await generateAIResponse(prompt);

    if (!reply) {
      throw new Error("Gemini je vratio prazan odgovor.");
    }

    res.json({
      success: true,
      reply
    });

  } catch (error) {
    console.error("Libria AI error:", error.message);

    const status = Number(error.status);

    if (status === 401 || status === 403) {
      return res.status(502).json({
        success: false,
        message: "Problem s Gemini API ključem. Provjeri konfiguraciju."
      });
    }

    if (status === 429 || status === 503) {
      return res.status(503).json({
        success: false,
        message: "Gemini je trenutno preopterećen. Pokušaj ponovo za nekoliko trenutaka."
      });
    }

    res.status(500).json({
      success: false,
      message: "Došlo je do greške prilikom komunikacije s AI tutorom."
    });
  }
});

// Generisanje kviza iz studentskog materijala
app.post("/api/quiz", async (req, res) => {
  try {
    const {
      materialText,
      materialTitle = "Materijal za učenje",
      questionCount = 10,
      difficulty = "Srednji",
      language = "Bosanski"
    } = req.body;

    if (
      !materialText ||
      typeof materialText !== "string" ||
      !materialText.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Tekst materijala nije dostavljen."
      });
    }

    const count = Number(questionCount);

    if (!Number.isInteger(count) || count < 5 || count > 20) {
      return res.status(400).json({
        success: false,
        message: "Broj pitanja mora biti između 5 i 20."
      });
    }

    if (materialText.length > 50000) {
      return res.status(413).json({
        success: false,
        message: "Materijal je predugačak. Pokušaj s kraćim materijalom."
      });
    }

    const allowedDifficulties = ["Lagani", "Srednji", "Teški"];
    const selectedDifficulty = allowedDifficulties.includes(difficulty)
      ? difficulty
      : "Srednji";

    const prompt = `
Ti si Libria AI, stručnjak za izradu kvalitetnih kvizova za studente.

Tvoj zadatak je da napraviš kviz ISKLJUČIVO na osnovu dostavljenog materijala.

NAZIV MATERIJALA:
${materialTitle}

JEZIK:
${language}

TEŽINA:
${selectedDifficulty}

BROJ PITANJA:
Tačno ${count} pitanja.

PRAVILA:
1. Koristi isključivo informacije iz dostavljenog materijala.
2. Nemoj izmišljati činjenice niti dodavati informacije koje nisu u materijalu.
3. Svako pitanje mora imati tačno četiri ponuđena odgovora.
4. Samo jedan odgovor smije biti tačan.
5. Pogrešni odgovori trebaju biti uvjerljivi, ali jasno netačni prema materijalu.
6. Pitanja trebaju provjeravati razumijevanje, a ne samo pamćenje pojedinačnih riječi.
7. Prilagodi složenost odabranom nivou težine.
8. Napiši kratko objašnjenje zašto je tačan odgovor ispravan.
9. Ne ponavljaj ista pitanja.
10. Sva pitanja, odgovori i objašnjenja moraju biti na jeziku ${language}.

VRATI ISKLJUČIVO ISPRAVAN JSON, bez Markdown oznaka i dodatnog teksta, u ovom obliku:

{
  "title": "Naziv kviza",
  "questions": [
    {
      "question": "Tekst pitanja",
      "options": [
        "Prvi odgovor",
        "Drugi odgovor",
        "Treći odgovor",
        "Četvrti odgovor"
      ],
      "correctAnswer": 0,
      "explanation": "Objašnjenje tačnog odgovora."
    }
  ]
}

correctAnswer je indeks tačnog odgovora: 0, 1, 2 ili 3.

DOSTAVLJENI MATERIJAL:
${materialText.trim()}
`;

    const aiResponse = await generateAIResponse(prompt);
    const quiz = parseAIJson(aiResponse);

    if (!validateQuiz(quiz, count)) {
      console.error("Gemini je vratio neispravan format kviza.");

      return res.status(502).json({
        success: false,
        message: "AI nije uspio napraviti ispravan kviz. Pokušaj ponovo."
      });
    }

    res.json({
      success: true,
      title: quiz.title || `Kviz: ${materialTitle}`,
      materialTitle,
      difficulty: selectedDifficulty,
      questions: quiz.questions
    });

  } catch (error) {
    console.error("Libria AI quiz error:", error.message);

    const status = Number(error.status);

    if (status === 401 || status === 403) {
      return res.status(502).json({
        success: false,
        message: "Problem s Gemini API ključem. Provjeri konfiguraciju."
      });
    }

    if (status === 429 || status === 503) {
      return res.status(503).json({
        success: false,
        message: "Gemini je trenutno preopterećen. Pokušaj ponovo za nekoliko trenutaka."
      });
    }

    res.status(500).json({
      success: false,
      message: "Došlo je do greške prilikom generisanja kviza."
    });
  }
});

// Generisanje kartica za učenje iz materijala
app.post("/api/flashcards", async (req, res) => {
  try {
    const {
      materialText,
      materialTitle = "Materijal za učenje",
      cardCount = 10,
      language = "Bosanski"
    } = req.body;

    if (
      !materialText ||
      typeof materialText !== "string" ||
      !materialText.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Tekst materijala nije dostavljen."
      });
    }

    const count = Number(cardCount);

    if (!Number.isInteger(count) || count < 5 || count > 30) {
      return res.status(400).json({
        success: false,
        message: "Broj kartica mora biti između 5 i 30."
      });
    }

    if (materialText.length > 50000) {
      return res.status(413).json({
        success: false,
        message: "Materijal je predugačak. Pokušaj s kraćim materijalom."
      });
    }

    const prompt = `
Ti si Libria AI, stručnjak za izradu kartica za aktivno učenje.

Na osnovu dostavljenog materijala napravi tačno ${count} kvalitetnih kartica.

NAZIV MATERIJALA:
${materialTitle}

JEZIK:
${language}

PRAVILA:
1. Koristi isključivo informacije iz dostavljenog materijala.
2. Nemoj izmišljati činjenice niti dodavati informacije koje nisu navedene.
3. Svaka kartica mora imati jasno i konkretno pitanje.
4. Odgovor treba biti tačan, razumljiv i dovoljno kratak za učenje.
5. Kartice trebaju pokriti različite dijelove materijala.
6. Izbjegavaj ponavljanje istih pitanja.
7. Pitanja trebaju provjeravati razumijevanje gradiva.
8. Ne otkrivaj odgovor u samom pitanju.
9. Sva pitanja i odgovori moraju biti na jeziku ${language}.
10. Vrati tačno ${count} kartica.

VRATI ISKLJUČIVO ISPRAVAN JSON, bez Markdown oznaka i dodatnog teksta:

{
  "title": "Naziv seta kartica",
  "cards": [
    {
      "question": "Pitanje za učenje",
      "answer": "Tačan odgovor"
    }
  ]
}

DOSTAVLJENI MATERIJAL:
${materialText.trim()}
`;

    const aiResponse = await generateAIResponse(prompt);
    const result = parseAIJson(aiResponse);

    if (!validateFlashcards(result, count)) {
      console.error("Gemini je vratio neispravan format kartica.");

      return res.status(502).json({
        success: false,
        message: "AI nije uspio napraviti ispravne kartice. Pokušaj ponovo."
      });
    }

    res.json({
      success: true,
      title: result.title || `Kartice: ${materialTitle}`,
      materialTitle,
      cards: result.cards
    });

  } catch (error) {
    console.error("Libria AI flashcards error:", error.message);

    const status = Number(error.status);

    if (status === 401 || status === 403) {
      return res.status(502).json({
        success: false,
        message: "Problem s Gemini API ključem. Provjeri konfiguraciju."
      });
    }

    if (status === 429 || status === 503) {
      return res.status(503).json({
        success: false,
        message: "Gemini je trenutno preopterećen. Pokušaj ponovo za nekoliko trenutaka."
      });
    }

    res.status(500).json({
      success: false,
      message: "Došlo je do greške prilikom generisanja kartica."
    });
  }
});

// AI preformulisanje pitanja za kartice koje korisnik ponavlja
app.post("/api/flashcards/rephrase", async (req, res) => {
  try {
    const {
      question,
      answer,
      previousQuestion = "",
      language = "Bosanski"
    } = req.body;

    if (
      typeof question !== "string" ||
      !question.trim() ||
      typeof answer !== "string" ||
      !answer.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Pitanje i odgovor su obavezni."
      });
    }

    const prompt = `
Ti si Libria AI, asistent za aktivno učenje.

Tvoj zadatak je da preformulišeš pitanje na kartici za učenje.

JEZIK:
${language}

ORIGINALNO PITANJE:
${question.trim()}

TAČAN ODGOVOR:
${answer.trim()}

PRETHODNA VERZIJA PITANJA:
${previousQuestion || "Nema prethodne verzije."}

PRAVILA:
1. Napiši novo pitanje koje provjerava potpuno isto znanje.
2. Sačuvaj isto značenje, obim i nivo težine.
3. Tačan odgovor mora ostati isti.
4. Ne dodaj nove činjenice niti informacije koje nisu sadržane u originalnom pitanju i odgovoru.
5. Nemoj samo zamijeniti jednu riječ sinonimom. Promijeni formulaciju pitanja.
6. Pitanje mora biti jasno i prirodno.
7. Nemoj uključiti odgovor u pitanje.
8. Nemoj ponoviti prethodnu formulaciju.
9. Odgovori isključivo na jeziku ${language}.

VRATI ISKLJUČIVO ISPRAVAN JSON:

{
  "question": "Novo, preformulisano pitanje"
}
`;

    const aiResponse = await generateAIResponse(prompt);
    const result = parseAIJson(aiResponse);

    if (
      !result ||
      typeof result.question !== "string" ||
      !result.question.trim()
    ) {
      return res.status(502).json({
        success: false,
        message: "AI nije uspio preformulisati pitanje. Pokušaj ponovo."
      });
    }

    res.json({
      success: true,
      question: result.question.trim()
    });

  } catch (error) {
    console.error("Libria AI rephrase error:", error.message);

    const status = Number(error.status);

    if (status === 401 || status === 403) {
      return res.status(502).json({
        success: false,
        message: "Problem s Gemini API ključem. Provjeri konfiguraciju."
      });
    }

    if (status === 429 || status === 503) {
      return res.status(503).json({
        success: false,
        message: "Gemini je trenutno preopterećen. Pokušaj ponovo za nekoliko trenutaka."
      });
    }

    res.status(500).json({
      success: false,
      message: "Došlo je do greške prilikom preformulisanja pitanja."
    });
  }
});

// Pokretanje servera
app.listen(PORT, () => {
  console.log(`Libria AI server running on http://localhost:${PORT}`);
  console.log(`Gemini model: ${MODEL}`);
});
