import OpenAI from 'openai';

if (!process.env.OPENAI_API_KEY) {
  console.error('Missing OPENAI_API_KEY in environment.');
}

export const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

export async function generateChatCompletion({ model, messages, temperature = 0.2, maxTokens = 512 }) {
  const response = await openai.chat.completions.create({
    model,
    messages,
    temperature,
    max_tokens: maxTokens
  });
  const choice = response.choices?.[0];
  return {
    text: choice?.message?.content ?? '',
    usage: response.usage ?? null,
    raw: response
  };
}



