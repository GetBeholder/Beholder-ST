// STConnectionProfileTransport smoke tests — lock down the host↔transport
// contract for the SillyTavern connection-profile (server-side proxy) path.
//
// The transport itself imports nothing from SillyTavern: the proxied-request call
// is INJECTED as `sendRequest`. These tests stub it to assert the exact call shape
// the ST adapter relies on (message array, greedy temperature override, preset/
// instruct bypass) and the response unwrapping (ExtractedData.content or a raw
// string), all under node with no ST / network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STConnectionProfileTransport } from '../engine/index.js';
import { messagesToChatML } from '../engine/st-profile-transport.js';

test('requires a sendRequest binding', () => {
    assert.throws(() => new STConnectionProfileTransport({ profileId: 'p1' }),
        /sendRequest is required/);
});

test('status reports the profile backend + resolved metadata', () => {
    const t = new STConnectionProfileTransport({
        profileId: 'p1',
        sendRequest: async () => ({ content: '' }),
        getProfileMeta: () => ({ name: 'My llama.cpp', model: 'beholder-q8' }),
    });
    const s = t.status();
    assert.equal(s.backend, 'st-connection-profile');
    assert.equal(s.state, 'ready');
    assert.equal(s.modelId, 'beholder-q8');
    assert.equal(s.profileName, 'My llama.cpp');
});

test('status is "unconfigured" with no profile id', () => {
    const t = new STConnectionProfileTransport({ profileId: '', sendRequest: async () => '' });
    assert.equal(t.status().state, 'unconfigured');
});

test('chatCompletion sends [system,user], forwards maxTokens, forces temp 0, bypasses preset/instruct', async () => {
    let seen = null;
    const t = new STConnectionProfileTransport({
        profileId: 'p1',
        sendRequest: async (profileId, messages, maxTokens, custom, overridePayload) => {
            seen = { profileId, messages, maxTokens, custom, overridePayload };
            return { content: '{"changed": false}' };
        },
    });
    const out = await t.chatCompletion({ system: 'SYS', user: 'USR', temperature: 0, maxTokens: 4096 });

    assert.equal(out, '{"changed": false}');
    assert.equal(seen.profileId, 'p1');
    assert.deepEqual(seen.messages, [
        { role: 'system', content: 'SYS' },
        { role: 'user', content: 'USR' },
    ]);
    assert.equal(seen.maxTokens, 4096);
    // The user's RP preset/instruct must NOT wrap Beholder's trained prompt.
    assert.equal(seen.custom.includePreset, false);
    assert.equal(seen.custom.includeInstruct, false);
    assert.equal(seen.custom.stream, false);
    assert.equal(seen.custom.extractData, true);
    // Greedy decoding (train/eval parity) is forced via the request-body override.
    assert.equal(seen.overridePayload.temperature, 0);
});

test('messagesToChatML builds a Qwen/ChatML frame ending in an open assistant turn', () => {
    const s = messagesToChatML([
        { role: 'system', content: 'SYS' },
        { role: 'user', content: 'USR' },
    ]);
    assert.equal(s,
        '<|im_start|>system\nSYS<|im_end|>\n' +
        '<|im_start|>user\nUSR<|im_end|>\n' +
        '<|im_start|>assistant\n');
});

test('text-completion profile sends a ChatML STRING, not a message array', async () => {
    let seenPrompt = null;
    const t = new STConnectionProfileTransport({
        profileId: 'p1',
        completionType: 'text',   // koboldcpp / llama.cpp / ooba in tc mode
        sendRequest: async (_id, prompt) => { seenPrompt = prompt; return { content: '{}' }; },
    });
    await t.chatCompletion({ system: 'SYS', user: 'USR', maxTokens: 100 });
    assert.equal(typeof seenPrompt, 'string', 'text profiles must get a formatted string, not an array');
    assert.match(seenPrompt, /<\|im_start\|>system\nSYS<\|im_end\|>/);
    assert.match(seenPrompt, /<\|im_start\|>assistant\n$/);
});

test('chat-completion profile (default) sends the message array', async () => {
    let seenPrompt = null;
    const t = new STConnectionProfileTransport({
        profileId: 'p1',
        sendRequest: async (_id, prompt) => { seenPrompt = prompt; return { content: '{}' }; },
    });
    await t.chatCompletion({ system: 'SYS', user: 'USR' });
    assert.ok(Array.isArray(seenPrompt), 'chat profiles keep the message array (server templates it)');
    assert.deepEqual(seenPrompt, [{ role: 'system', content: 'SYS' }, { role: 'user', content: 'USR' }]);
});

test('chatCompletion accepts a raw-string host response too', async () => {
    const t = new STConnectionProfileTransport({
        profileId: 'p1',
        sendRequest: async () => 'raw text',
    });
    assert.equal(await t.chatCompletion({ system: 's', user: 'u' }), 'raw text');
});

test('chatCompletion returns "" when the host yields no content', async () => {
    const t = new STConnectionProfileTransport({
        profileId: 'p1',
        sendRequest: async () => ({ reasoning: 'hmm' }),   // no content field
    });
    assert.equal(await t.chatCompletion({ system: 's', user: 'u' }), '');
});

test('chatCompletion throws when no profile is selected', async () => {
    const t = new STConnectionProfileTransport({ profileId: '', sendRequest: async () => '' });
    await assert.rejects(() => t.chatCompletion({ system: 's', user: 'u' }),
        /no connection profile selected/);
});

test('the injected abort signal is forwarded to the host', async () => {
    const ac = new AbortController();
    let seenSignal = null;
    const t = new STConnectionProfileTransport({
        profileId: 'p1',
        sendRequest: async (_id, _m, _mt, custom) => { seenSignal = custom.signal; return { content: 'ok' }; },
    });
    await t.chatCompletion({ system: 's', user: 'u', signal: ac.signal });
    assert.equal(seenSignal, ac.signal);
});
