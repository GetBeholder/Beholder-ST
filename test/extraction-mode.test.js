// Extraction-mode tests — the model-blind fix (FIX_CONNECTOR_MODEL_BLIND).
//
// beholder mode (cfg.systemPrompt empty) → the 5 trained short passes.
// generic mode  (cfg.systemPrompt set)   → ONE mono call with that prompt.
// Either way extract() reports `systemUsed` = the prompt(s) that ACTUALLY ran, so
// the host capture/Doctor/reproducer stop logging a phantom prompt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extract, EXTRACTION_SYSTEM_4K, EXTRACTION_SYSTEM_V2_SHORT } from '../extractor.js';
import { LANE_ORDER } from '../short_pass_prompts.js';

function mockTransport() {
    const calls = [];
    return {
        calls,
        async chatCompletion({ system, user }) { calls.push({ system, user }); return '{"changed": false}'; },
    };
}

test('EXTRACTION_SYSTEM_4K is exported, ~3.7k chars, and distinct from the Beholder prompt', () => {
    assert.equal(typeof EXTRACTION_SYSTEM_4K, 'string');
    assert.ok(EXTRACTION_SYSTEM_4K.length > 3000 && EXTRACTION_SYSTEM_4K.length <= 4000,
        `expected ~3709 chars (<=4000 cap), got ${EXTRACTION_SYSTEM_4K.length}`);
    assert.match(EXTRACTION_SYSTEM_4K, /output JSON only/i);
    assert.notEqual(EXTRACTION_SYSTEM_4K, EXTRACTION_SYSTEM_V2_SHORT);
});

test('beholder mode (no cfg.systemPrompt) runs the 5 short passes; systemUsed tags every lane', async () => {
    const t = mockTransport();
    const res = await extract({ canonical: 'hi', prevState: {}, personaName: null, cfg: {}, transport: t });
    assert.equal(t.calls.length, LANE_ORDER.length, 'one call per lane');
    for (const lane of LANE_ORDER) {
        assert.ok(res.systemUsed.includes(`[${lane}]`), `systemUsed should tag [${lane}]`);
    }
    // None of the 5 systems should be the generic mono prompt.
    for (const c of t.calls) assert.notEqual(c.system, EXTRACTION_SYSTEM_4K);
});

test('generic mode (cfg.systemPrompt set) makes ONE mono call and reports that exact prompt', async () => {
    const t = mockTransport();
    const res = await extract({
        canonical: 'hi', prevState: {}, personaName: null,
        cfg: { systemPrompt: 'CUSTOM-PROMPT' }, transport: t,
    });
    assert.equal(t.calls.length, 1, 'generic mode is a single mono call, not 5 passes');
    assert.equal(t.calls[0].system, 'CUSTOM-PROMPT');
    assert.equal(res.systemUsed, 'CUSTOM-PROMPT', 'reproducer must log the real prompt');
});

test('generic mode with the 4k prompt fires once with exactly that prompt', async () => {
    const t = mockTransport();
    const res = await extract({
        canonical: 'She dons a red cloak.', prevState: {}, personaName: null,
        cfg: { systemPrompt: EXTRACTION_SYSTEM_4K }, transport: t,
    });
    assert.equal(t.calls.length, 1);
    assert.equal(res.systemUsed, EXTRACTION_SYSTEM_4K);
});
