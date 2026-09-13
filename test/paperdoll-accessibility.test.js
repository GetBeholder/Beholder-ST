import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderDollPanel, setDollLayout } from '../paperdoll.js';

const state = {
    Mari: {
        species: 'human',
        body: {
            chest: { worn: [{ item: 'coat', damage: 'broken' }] },
            left_hand: { holding: { item: 'lantern' } },
            right_foot: { bare: true },
            right_arm: { missing: true },
            head: { wounds: [{ text: 'cut', severity: 'serious' }] },
        },
    },
};

for (const layout of ['paired', 'columns']) {
    for (const view of ['front', 'back']) {
        test(`all ${layout}/${view} slot cards are named keyboard controls`, () => {
            setDollLayout(layout);
            const { html } = renderDollPanel(state, 'Mari', new Set(), view);
            const cards = [...html.matchAll(/<div class="[^"]*\bbh-slot-card(?: [^"]*)?"([^>]*)>/g)];
            assert.ok(cards.length > 0, 'fixture must render slot cards');
            for (const [, attributes] of cards) {
                assert.match(attributes, /role="button"/);
                assert.match(attributes, /tabindex="0"/);
                assert.match(attributes, /data-slot="[^"]+"/);
            }
            // The visible slot and state supply each button's accessible name.
            assert.match(html, /class="bh-slot-name"/);
            assert.match(html, /coat/);
            assert.match(html, /lantern/);
        });
    }
}
