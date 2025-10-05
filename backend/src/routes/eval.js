import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import pLimit from 'p-limit';
import { supabase } from '../supabase.js';
import fetch from 'node-fetch';
import { generateChatCompletion } from '../openai.js';

const router = express.Router();

function applyTemplate(template, inputText) {
  return template.replaceAll('{{input}}', inputText);
}

async function callEvalService(payload) {
  const url = `${process.env.EVAL_SERVICE_URL || 'http://127.0.0.1:8000'}/evaluate`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Eval service error: ${res.status} ${text}`);
  }
  return await res.json();
}

router.post('/eval', async (req, res) => {
  try {
    const { inputs, prompts, model = 'gpt-4o', temperature = 0.2, maxTokens = 512, groundTruths = null, runName = null, trulens = null } = req.body || {};

    if (!Array.isArray(inputs) || inputs.length === 0) {
      return res.status(400).json({ error: 'inputs must be a non-empty array of strings' });
    }
    if (!Array.isArray(prompts) || prompts.length === 0) {
      return res.status(400).json({ error: 'prompts must be a non-empty array of { name, template }' });
    }

    const runId = uuidv4();
    const now = new Date().toISOString();

    await supabase.from('prompt_runs').insert({ id: runId, created_at: now, model, temperature, name: runName });

    const inputRows = inputs.map((text) => ({ id: uuidv4(), run_id: runId, text }));
    const promptRows = prompts.map((p) => ({ id: uuidv4(), run_id: runId, name: p.name, template: p.template }));

    await supabase.from('inputs').insert(inputRows);
    await supabase.from('prompts').insert(promptRows);

    const inputIdByIndex = inputRows.map((r) => r.id);
    const promptIdByIndex = promptRows.map((r) => r.id);

    const limit = pLimit(4);
    const generationTasks = [];
    for (let i = 0; i < inputs.length; i++) {
      for (let j = 0; j < prompts.length; j++) {
        const userText = applyTemplate(prompts[j].template, inputs[i]);
        generationTasks.push(limit(async () => {
          const { text, usage, raw } = await generateChatCompletion({
            model,
            temperature,
            maxTokens,
            messages: [
              { role: 'user', content: userText }
            ]
          });
          return { i, j, text, usage, raw };
        }));
      }
    }

    const generations = await Promise.all(generationTasks);

    const outputsMatrix = Array.from({ length: inputs.length }, () => Array(prompts.length).fill(''));
    for (const g of generations) {
      outputsMatrix[g.i][g.j] = g.text;
    }

    const evalPayload = {
      inputs,
      prompts,
      outputs: outputsMatrix,
      ground_truths: Array.isArray(groundTruths) ? groundTruths : null,
      trulens: trulens && typeof trulens === 'object' ? trulens : undefined
    };

    const evalResults = await callEvalService(evalPayload);

    const responseRows = [];
    for (let i = 0; i < inputs.length; i++) {
      for (let j = 0; j < prompts.length; j++) {
        const gen = generations.find((g) => g.i === i && g.j === j);
        const metrics = evalResults?.metrics?.[i]?.[j] ?? null;
        responseRows.push({
          id: uuidv4(),
          run_id: runId,
          input_id: inputIdByIndex[i],
          prompt_id: promptIdByIndex[j],
          output_text: gen?.text ?? '',
          usage_json: gen?.usage ? JSON.stringify(gen.usage) : null,
          metrics_json: metrics ? JSON.stringify(metrics) : null
        });
      }
    }

    await supabase.from('responses').insert(responseRows);

    res.json({
      runId,
      model,
      temperature,
      inputs,
      prompts,
      outputs: outputsMatrix,
      metrics: evalResults?.metrics ?? null
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message || 'Internal Server Error' });
  }
});

export default router;


