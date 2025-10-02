import express from 'express';
import { supabase } from '../supabase.js';
import { Parser } from 'json2csv';

const router = express.Router();

async function fetchRunRows(runId) {
  const { data: responses, error } = await supabase
    .from('responses')
    .select('id, output_text, usage_json, metrics_json, input:inputs(text), prompt:prompts(name, template)')
    .eq('run_id', runId);
  if (error) throw error;
  return responses || [];
}

router.get('/export/json', async (req, res) => {
  try {
    const runId = req.query.runId;
    if (!runId) return res.status(400).json({ error: 'runId is required' });
    const rows = await fetchRunRows(runId);
    res.setHeader('Content-Type', 'application/json');
    res.send(JSON.stringify(rows, null, 2));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message || 'Internal Server Error' });
  }
});

router.get('/export/csv', async (req, res) => {
  try {
    const runId = req.query.runId;
    if (!runId) return res.status(400).json({ error: 'runId is required' });
    const rows = await fetchRunRows(runId);
    const flat = rows.map((r) => ({
      input_text: r.input?.text ?? '',
      prompt_name: r.prompt?.name ?? '',
      prompt_template: r.prompt?.template ?? '',
      output_text: r.output_text,
      usage_json: r.usage_json,
      metrics_json: r.metrics_json
    }));
    const parser = new Parser();
    const csv = parser.parse(flat);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename=run-${runId}.csv`);
    res.send(csv);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message || 'Internal Server Error' });
  }
});

export default router;



