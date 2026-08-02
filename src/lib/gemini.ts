import { GoogleGenerativeAI } from '@google/generative-ai';
import dotenv from 'dotenv';

dotenv.config();

const apiKey = process.env.GEMINI_API_KEY;

if (!apiKey) {
  throw new Error('GEMINI_API_KEY is not set');
}

const genAI = new GoogleGenerativeAI(apiKey);
const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });

export async function summarizeAnnouncement(overview: string) {
  const prompt = `Summarize this university department announcement clearly and concisely for students. Keep it under 100 words. Preserve dates, deadlines, and action items exactly.\n\n${overview}`;
  const result = await model.generateContent(prompt);
  const response = await result.response;
  return response.text();
}

export async function answerFromContext(rawOverview: string, question: string) {
  const prompt = `You are DCISM-HELPER, a friendly assistant for university announcements. Answer only using the context below. If the answer isn't in the context, say you don't know and offer to forward the question to the department via feedback. Context: ${rawOverview}\n\nQuestion: ${question}`;
  const result = await model.generateContent(prompt);
  const response = await result.response;
  return response.text();
}
