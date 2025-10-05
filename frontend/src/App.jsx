import { useMemo, useState } from 'react'
import './App.css'

const defaultPrompts = [
  { name: 'Baseline', template: 'Answer concisely: {{input}}' },
  { name: 'Detailed', template: 'Explain step by step and cite facts: {{input}}' }
]

export default function App() {
  const [inputs, setInputs] = useState('What is the capital of France?\nName two landmarks.');
  const [prompts, setPrompts] = useState(defaultPrompts);
  const [model, setModel] = useState('gpt-4o');
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [groundTruthsText, setGroundTruthsText] = useState('');
  const [trulensEnabled, setTrulensEnabled] = useState(false);

  const inputList = useMemo(() => inputs.split('\n').map(s => s.trim()).filter(Boolean), [inputs]);
  const groundTruthList = useMemo(() => {
    // Map lines to strings; allow blank lines to represent null
    return groundTruthsText
      .split('\n')
      .map(s => s.trim())
      .filter((_, idx) => idx < inputList.length) // cap to number of inputs
      .map(s => (s.length === 0 ? null : s));
  }, [groundTruthsText, inputList.length]);

  async function runEval() {
    setIsLoading(true);
    setResult(null);
    try {
      const res = await fetch('/api/eval', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          inputs: inputList,
          prompts,
          model,
          // Only send groundTruths if any non-null provided; backend treats null/omitted the same
          groundTruths: groundTruthList.some(v => v !== null) ? groundTruthList : null,
          ...(trulensEnabled ? { trulens: { enabled: true, metrics: ['relevance'] } } : {})
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Request failed');
      setResult(data);
    } catch (e) {
      alert(e.message);
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="container app-shell">
      <div className="app-header">
        <div>
          <h2 className="title">LLM Prompt Evaluation Playground</h2>
          <p className="subtitle">Run prompts across inputs, compare outputs, and view quick metrics.</p>
        </div>
        <div className="toolbar">
          {result?.runId && (
            <>
              <a className="badge" href={`/api/export/json?runId=${result.runId}`} target="_blank">Export JSON</a>
              <a className="badge" href={`/api/export/csv?runId=${result.runId}`} target="_blank">Export CSV</a>
            </>
          )}
        </div>
      </div>

      <div className="content-grid">
        <div className="col surface card">
          <h2 className="section-title">Inputs & Model</h2>
          <div className="stack-md">
            <div className="stack-sm">
              <label>Inputs (one per line)</label>
              <textarea value={inputs} onChange={(e) => setInputs(e.target.value)} rows={6} />
            </div>
            <div className="stack-sm">
              <label>Model</label>
              <input value={model} onChange={(e) => setModel(e.target.value)} />
            </div>
            <div className="stack-sm">
              <label>TruLens</label>
              <div>
                <label>
                  <input
                    type="checkbox"
                    checked={trulensEnabled}
                    onChange={(e) => setTrulensEnabled(e.target.checked)}
                  />{' '}
                  Enable TruLens relevance (requires eval service OPENAI key)
                </label>
              </div>
            </div>
            <div className="stack-sm">
              <label>Ground truths (optional, one per input line; leave blank for none)</label>
              <textarea
                value={groundTruthsText}
                onChange={(e) => setGroundTruthsText(e.target.value)}
                rows={6}
                placeholder={
                  inputList.length
                    ? `Provide up to ${inputList.length} lines; blank lines mean no ground truth.`
                    : 'Add inputs above; add one ground truth per input (optional).'
                }
              />
            </div>
            <div className="actions">
              <button className="primary" onClick={runEval} disabled={isLoading || inputList.length === 0 || prompts.length === 0}>
                {isLoading ? 'Running…' : 'Run Evaluation'}
              </button>
            </div>
          </div>
        </div>

        <div className="col surface card">
          <h2 className="section-title">Prompts</h2>
          <div className="stack-md">
            {prompts.map((p, idx) => (
              <div key={idx} className="prompt-row">
                <input
                  value={p.name}
                  onChange={(e) => {
                    const next = [...prompts];
                    next[idx] = { ...next[idx], name: e.target.value };
                    setPrompts(next);
                  }}
                  placeholder="Name"
                />
                <input
                  value={p.template}
                  onChange={(e) => {
                    const next = [...prompts];
                    next[idx] = { ...next[idx], template: e.target.value };
                    setPrompts(next);
                  }}
                  placeholder="Template with {{input}}"
                />
              </div>
            ))}
            <div>
              <button className="ghost" onClick={() => setPrompts([...prompts, { name: 'Prompt ' + (prompts.length + 1), template: '{{input}}' }])}>+ Add Prompt</button>
            </div>
          </div>
        </div>
      </div>

      {result && (
        <div className="surface card">
          <h3 className="section-title">Results</h3>
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Input</th>
                  {result.prompts.map((p, j) => (
                    <th key={j}>{p.name}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {result.inputs.map((inp, i) => (
                  <tr key={i}>
                    <td style={{ whiteSpace: 'pre-wrap' }}>{inp}</td>
                    {result.outputs[i].map((out, j) => (
                      <td key={j}>
                        <div className="cell-output">{out}</div>
                        {result.metrics?.[i]?.[j] && (
                          <div className="cell-metrics">
                            <small className="metric">
                              len: {result.metrics[i][j].response_length} · cons: {result.metrics[i][j].pairwise_cosine_consistency?.toFixed?.(2)}
                              {result.metrics[i][j].cosine_to_truth != null && (
                                <> · cos(gt): {result.metrics[i][j].cosine_to_truth.toFixed(2)}</>
                              )}
                              {result.metrics[i][j].bleu_to_truth != null && (
                                <> · BLEU: {result.metrics[i][j].bleu_to_truth.toFixed(1)}</>
                              )}
                            {result.metrics[i][j].trulens_relevance != null && (
                              <> · trl_rel: {result.metrics[i][j].trulens_relevance?.toFixed?.(2) ?? result.metrics[i][j].trulens_relevance}</>
                            )}
                            </small>
                          </div>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
