import { GoogleGenerativeAI } from '@google/generative-ai';
import dotenv from 'dotenv';

dotenv.config();

const apiKey = process.env.GEMINI_API_KEY;

if (!apiKey) {
  throw new Error('GEMINI_API_KEY is not set');
}

const genAI = new GoogleGenerativeAI(apiKey);
const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });

const TOPICS = [
  'arrays', 'strings', 'recursion', 'loops & conditionals', 'sorting basics',
  'data structures (stacks/queues)', 'big-O intuition', 'OOP basics', 'SQL basics',
];

export function pickTopic(excluded: string[]): string {
  const pool = TOPICS.filter((topic) => !excluded.includes(topic));
  const choices = pool.length ? pool : TOPICS;
  return choices[Math.floor(Math.random() * choices.length)];
}

export async function generateChallenge(topic: string, difficulty: 'easy' | 'medium' | 'hard') {
  const prompt = `
Generate one short ${difficulty} coding challenge for a 2nd-year CS student, on the topic "${topic}".
Keep it solvable in under 15 minutes without a compiler — reasoning/pseudocode/short-snippet answers are fine.
Respond with ONLY valid JSON, no markdown fences:
{"question": "...", "expectedApproach": "a 2-3 sentence description of what a correct answer should cover"}
`.trim();

  const result = await model.generateContent(prompt);
  const text = result.response.text().replace(/```json|```/g, '').trim();
  return JSON.parse(text) as { question: string; expectedApproach: string };
}

export async function evaluateSubmission(
  question: string,
  expectedApproach: string,
  userAnswer: string,
) {
  const prompt = `
You are grading a student's answer to a coding challenge.

Question: ${question}
What a correct answer should cover: ${expectedApproach}
Student's answer: ${userAnswer}

Be reasonably lenient — partial correct reasoning with the right idea counts as correct.
Respond with ONLY valid JSON, no markdown fences:
{"correct": true or false, "feedback": "one short encouraging sentence explaining why"}
`.trim();

  const result = await model.generateContent(prompt);
  const text = result.response.text().replace(/```json|```/g, '').trim();
  return JSON.parse(text) as { correct: boolean; feedback: string };
}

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
