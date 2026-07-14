// Beholder engine — the host-proxied (SillyTavern connection-profile) transport.
//
// HOST-AGNOSTIC: like the other transports (transport.js / webllm-transport.js)
// this file never imports SillyTavern. The one host-specific capability it needs
// — "send this [system, user] turn through the host's SERVER-SIDE proxy" — is
// INJECTED as `sendRequest`. The ST adapter (index.js) binds that to
// `getContext().ConnectionManagerRequestService.sendRequest`; a different host
// could bind its own server-side proxy.
//
// WHY THIS EXISTS: the remote transport (transport.js) does a plain browser
// `fetch()` straight to the model server. When SillyTavern runs on a different
// origin than the model server (ST on a remote box, llama.cpp on the user's PC),
// that cross-origin fetch is CORS-blocked, and the in-browser WebLLM path needs a
// secure context (https/localhost) the user may not have. Routing the call
// through the SillyTavern SERVER instead means the browser only ever talks to the
// same origin it loaded from (no CORS, no mixed-content, no WebGPU requirement)
// and the ST server makes the outbound request — exactly how the user's main RP
// model already connects.
//
// PARITY INVARIANT: `chatCompletion` forwards `temperature` / `maxTokens`
// UNCHANGED. temperature is pushed via the request-body override so greedy
// decoding (temp 0, train/eval parity) survives even though the connection
// profile's own preset is deliberately NOT applied (includePreset:false).

import { runWithExtractSlot } from '../extractor.js';

/**
 * Format a [system, user] turn as a ChatML prompt string.
 *
 * A CHAT-completion profile lets the server apply the model's own chat template,
 * so we hand it the raw message array. A TEXT-completion profile (koboldcpp /
 * llama.cpp / ooba in 'tc' mode) applies NO template — SillyTavern would just
 * concatenate the message contents ("system\n\nuser"), which the Beholder Qwen
 * model was never trained on. Beholder is a ChatML model, so for the text path we
 * build the ChatML frame ourselves and send it as a plain string (ST forwards a
 * string prompt verbatim).
 *
 * @param {Array<{role: string, content: string}>} messages
 * @returns {string}
 */
export function messagesToChatML(messages) {
    let out = '';
    for (const m of messages || []) {
        out += `<|im_start|>${m.role}\n${m.content ?? ''}<|im_end|>\n`;
    }
    return out + '<|im_start|>assistant\n';
}

/**
 * STConnectionProfileTransport — extraction through the host's server-side
 * connection-profile proxy.
 *
 * @implements {import('./transport.js').InferenceTransport}
 */
export class STConnectionProfileTransport {
    /**
     * @param {object} deps
     * @param {string} deps.profileId
     *   The host connection-profile id to send through.
     * @param {(profileId: string,
     *          messages: Array<{role: string, content: string}>,
     *          maxTokens: number,
     *          custom: object,
     *          overridePayload: object) => Promise<{content?: string}|string>} deps.sendRequest
     *   Host binding for the server-side proxied request. For SillyTavern this is
     *   `ConnectionManagerRequestService.sendRequest`, which returns
     *   `{ content, reasoning }` (extractData) — we read `.content`. A host that
     *   returns the raw string is also accepted.
     * @param {() => ({name?: string, model?: string, api?: string}|null)} [deps.getProfileMeta]
     *   Optional: resolve the profile's display metadata for status()/the Doctor.
     * @param {'chat'|'text'} [deps.completionType='chat']
     *   'chat' = the profile is a Chat Completion source (server templates the
     *   message array). 'text' = a Text Completion source (no server template →
     *   we send a ChatML string). The host derives this from the profile's API.
     */
    constructor({ profileId, sendRequest, getProfileMeta, completionType } = {}) {
        if (typeof sendRequest !== 'function') {
            throw new Error('STConnectionProfileTransport: sendRequest is required');
        }
        this.profileId = profileId || '';
        this._sendRequest = sendRequest;
        this._getProfileMeta = typeof getProfileMeta === 'function' ? getProfileMeta : () => null;
        this.completionType = completionType === 'text' ? 'text' : 'chat';
    }

    // The host proxy is reachable on demand; there is nothing to warm up. A
    // reachability check lives in the Doctor view, not on the hot path.
    async ready() { /* no-op */ }

    /**
     * One stateless [system, user] extraction turn through the host proxy.
     *
     * The connection profile's completion PRESET and instruct template are
     * intentionally bypassed (includePreset:false / includeInstruct:false) so the
     * user's RP preset (its system prompt, sampler settings, etc.) never wraps or
     * perturbs Beholder's exact trained prompt. Greedy decoding is forced with an
     * explicit `temperature` in the request-body override.
     *
     * @param {{ system: string, user: string, temperature?: number,
     *   maxTokens?: number, signal?: AbortSignal }} args
     * @returns {Promise<string>} the model's raw assistant text
     */
    async chatCompletion({ system, user, temperature = 0, maxTokens = 512, signal } = {}) {
        if (!this.profileId) {
            throw new Error('STConnectionProfileTransport: no connection profile selected');
        }
        const messages = [
            { role: 'system', content: system },
            { role: 'user', content: user },
        ];
        // Chat-completion profile → send the message array (server applies the chat
        // template). Text-completion profile → send a ChatML string ourselves.
        const prompt = this.completionType === 'text' ? messagesToChatML(messages) : messages;
        // Serialise against the shared single-slot semaphore (a local server the
        // proxy forwards to processes one request at a time). The 5 lanes fan out
        // via Promise.all upstream; this keeps them from flooding it.
        const res = await runWithExtractSlot(() => this._sendRequest(
            this.profileId,
            prompt,
            maxTokens,
            { stream: false, extractData: true, includePreset: false, includeInstruct: false, signal },
            { temperature },
        ));
        // ExtractedData is `{ content, reasoning }`; tolerate a raw-string host too.
        if (typeof res === 'string') return res;
        return res?.content ?? '';
    }

    status() {
        const meta = this._getProfileMeta() || {};
        return {
            state: this.profileId ? 'ready' : 'unconfigured',
            modelId: meta.model || undefined,
            profileName: meta.name || undefined,
            backend: 'st-connection-profile',
        };
    }
}
