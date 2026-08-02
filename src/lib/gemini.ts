import { GoogleGenerativeAI } from '@google/generative-ai';
import dotenv from 'dotenv';
import { validateEnvironment } from './config';

dotenv.config();
validateEnvironment();

const apiKey = process.env.GEMINI_API_KEY;
const modelName = process.env.GEMINI_MODEL || 'gemini-3.5-flash';
const DEFAULT_GEMINI_TIMEOUT_MS = 15_000;

const TOPICS = [
  'arrays', 'strings', 'recursion', 'loops & conditionals', 'sorting basics',
  'data structures (stacks/queues)', 'big-O intuition', 'OOP basics', 'SQL basics',
];

let model: ReturnType<GoogleGenerativeAI['getGenerativeModel']> | null = null;

function getGeminiTimeoutMs() {
  const configuredTimeout = Number(process.env.GEMINI_TIMEOUT_MS);
  return Number.isFinite(configuredTimeout) && configuredTimeout > 0
    ? configuredTimeout
    : DEFAULT_GEMINI_TIMEOUT_MS;
}

async function withTimeout<T>(operation: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;

  try {
    return await Promise.race([
      operation,
      new Promise<T>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`Gemini request timed out after ${timeoutMs}ms`)),
          timeoutMs,
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function getModel() {
  if (!model) {
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY is not set');
    }

    const genAI = new GoogleGenerativeAI(apiKey);
    model = genAI.getGenerativeModel({ model: modelName });
  }

  return model;
}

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

  try {
    const result = await withTimeout(
      getModel().generateContent(prompt),
      getGeminiTimeoutMs(),
    );
    const text = result.response.text().replace(/```json|```/g, '').trim();
    return JSON.parse(text) as { question: string; expectedApproach: string };
  } catch (error) {
    console.error('Gemini challenge generation failed:', error);
    return {
      question: `Try to explain a ${difficulty} concept related to ${topic}.`,
      expectedApproach: 'Describe the key idea in a few clear steps and mention why your approach works.',
    };
  }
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

  try {
    const result = await getModel().generateContent(prompt);
    const text = result.response.text().replace(/```json|```/g, '').trim();
    return JSON.parse(text) as { correct: boolean; feedback: string };
  } catch (error) {
    console.error('Gemini submission evaluation failed:', error);
    return {
      correct: false,
      feedback: 'I could not verify that answer right now, but your effort still counts. Please try again in a moment.',
    };
  }
}

export async function summarizeAnnouncement(overview: string) {
  const prompt = `Summarize this university department announcement clearly and concisely for students. Keep it under 100 words. Preserve dates, deadlines, and action items exactly.\n\n${overview}`;

  try {
    const result = await withTimeout(
      getModel().generateContent(prompt),
      getGeminiTimeoutMs(),
    );
    const response = await result.response;
    return response.text();
  } catch (error) {
    console.error('Gemini announcement summarization failed:', error);
    return 'A summary could not be generated right now. Please check the original announcement for details.';
  }
}

export async function answerFromContext(rawOverview: string, question: string) {
  const prompt = `You are DCISM-HELPER, a friendly assistant for university announcements. Answer only using the context below. If the answer isn't in the context, say you don't know and offer to forward the question to the department via feedback. Context: ${rawOverview}\n\nQuestion: ${question}`;

  try {
    const result = await getModel().generateContent(prompt);
    const response = await result.response;
    return response.text();
  } catch (error) {
    console.error('Gemini context answer failed:', error);
    return 'I could not answer that from the announcement context right now. Please try again in a moment.';
  }
}
