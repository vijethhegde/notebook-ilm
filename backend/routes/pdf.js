import express from "express";
import multer from "multer";
import OpenAI from "openai";
import dotenv from "dotenv";
import { PDFParse } from "pdf-parse"; // ✅ Named import for v2.x

dotenv.config();

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
});

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// ✅ Upload and parse PDF with v2.4.5
router.post("/upload", upload.single("file"), async (req, res) => {
  let parser = null;

  try {
    if (!req.file) {
      return res.status(400).json({ error: "No file uploaded" });
    }

    console.log(
      `📄 Received file: ${req.file.originalname} (${req.file.size} bytes)`
    );

    if (req.file.mimetype !== "application/pdf") {
      return res.status(400).json({ error: "Only PDF files are allowed" });
    }

    console.log("🔄 Creating PDF parser...");

    // ✅ CORRECT API for v2.4.5
    parser = new PDFParse({ data: req.file.buffer });

    console.log("📖 Extracting text...");

    // ✅ Get text content - returns object with text and total pages
    const result = await parser.getText();

    if (!result.text?.trim()) {
      throw new Error("No readable text found in PDF");
    }

    console.log("✅ Extracted text length:", result.text.length);
    console.log("📊 Total pages:", result.total);

    // ✅ IMPORTANT: Clean up resources
    await parser.destroy();
    console.log("🧹 Parser destroyed");

    res.json({
      text: result.text,
      pages: result.total,
      success: true,
    });
  } catch (err) {
    console.error("❌ PDF parsing error:", err.message);
    console.error("Stack:", err.stack);

    // Clean up on error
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

// ✅ Ask AI about PDF content
router.post("/ask", async (req, res) => {
  try {
    const { question, pdfText } = req.body;

    if (!question || !pdfText) {
      return res.status(400).json({ error: "Missing question or PDF text" });
    }

    console.log(`🤖 AI Question: ${question.substring(0, 100)}...`);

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
      max_tokens: 1000,
      temperature: 0.7,
    });

    const answer =
      response.choices[0]?.message?.content || "No response received.";

    console.log("✅ AI Response generated");
    res.json({ answer });
  } catch (err) {
    console.error("❌ AI request failed:", err.message);

    // ✅ Fallback mode for demos or quota limits
    res.json({
      answer: `⚠️ (Mock Response) Unable to contact OpenAI right now. 
Here’s a sample answer for your question: "${req.body.question}" based on PDF context.`,
    });
  }
});

export default router;
