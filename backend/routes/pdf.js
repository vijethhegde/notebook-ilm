import express from "express";
import multer from "multer";
import OpenAI from "openai";
import dotenv from "dotenv";
import { PDFParse } from "pdf-parse";

dotenv.config();

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
});

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

router.post("/upload", upload.single("file"), async (req, res) => {
  let parser = null;

  try {
    if (!req.file) {
      return res.status(400).json({ error: "No file uploaded" });
    }

    if (req.file.mimetype !== "application/pdf") {
      return res.status(400).json({ error: "Only PDF files are allowed" });
    }

    parser = new PDFParse({ data: req.file.buffer });
    const result = await parser.getText();

    if (!result.text?.trim()) {
      throw new Error("No readable text found in PDF");
    }
    await parser.destroy();

    res.json({
      text: result.text,
      pages: result.total,
      fileName: req.file.originalname,
      success: true,
    });
  } catch (err) {
    if (parser) {
      try {
        await parser.destroy();
      } catch (destroyErr) {
        console.error("Error during cleanup:", destroyErr.message);
      }
    }

    res.status(500).json({
      error: "PDF parsing failed",
      details: err.message,
    });
  }
});

router.post("/ask", async (req, res) => {
  try {
    const { question, pdfText } = req.body;

    if (!question || !pdfText) {
      return res.status(400).json({ error: "Missing question or PDF text" });
    }

    const response = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "system",
          content:
            "You are a helpful assistant that answers questions based on the provided PDF text. Be concise and accurate.",
        },
        {
          role: "user",
          content: `PDF Content:\n${pdfText}\n\nQuestion: ${question}`,
        },
      ],
      max_tokens: 800,
      temperature: 0.7,
    });

    const answer =
      response.choices[0]?.message?.content || "No response received.";
    res.json({ answer });
  } catch (err) {
    // Mock fallback
    if (err.message.includes("429") || err.message.includes("quota")) {
      return res.json({
        answer: `(Mock AI Response)
Your OpenAI API quota has expired — showing a sample answer for demo purposes.

Question: "${req.body.question}"
---
Based on the PDF text, it seems related to the document's main topic.
Once your OpenAI key is reactivated, this will return full AI-generated answers.`,
      });
    }

    res.json({
      answer: `(Mock AI Response)
OpenAI API is temporarily unavailable.
Here's a sample answer for your question:
"${req.body.question}"

→ Based on the PDF content, it seems relevant to the document’s main topic.`,
    });
  }
});
export default router;
