-- =============================================================
-- KRYOFALCON migration 030: five-size public copy
-- Additive and guarded. No table is renamed or dropped and no row is
-- deleted. Each statement only touches a page whose text still carries
-- the old three-size wording, so an Admin edit made later is never
-- overwritten. The five official sizes are 200 ml, 250 ml, 500 ml,
-- 750 ml and 1 litre.
-- =============================================================

UPDATE website_pages
   SET summary          = REPLACE(summary, '250 ml, 500 ml and 1 litre', '200 ml, 250 ml, 500 ml, 750 ml and 1 litre'),
       content          = REPLACE(content, '250 ml, 500 ml and 1 litre', '200 ml, 250 ml, 500 ml, 750 ml and 1 litre'),
       hero_subtitle    = REPLACE(hero_subtitle, '250 ml, 500 ml and 1 litre', '200 ml, 250 ml, 500 ml, 750 ml and 1 litre'),
       meta_description = REPLACE(meta_description, '250 ml, 500 ml and 1 litre', '200 ml, 250 ml, 500 ml, 750 ml and 1 litre')
 WHERE id IN (2, 30);

UPDATE website_pages
   SET content = '<h2>Packaged drinking water</h2>
<p>Five sizes, each with its own proportionate label design and bottle mockup in the Design Studio:</p>
<ul>
<li><strong>200 ml</strong> — the smallest serve, for welcome trays, conference water stations and gift packs.</li>
<li><strong>250 ml</strong> — compact single-serve bottle for events, schools and short meetings.</li>
<li><strong>500 ml</strong> — the everyday size for meetings, dining and daily hydration.</li>
<li><strong>750 ml</strong> — a mid-size serve for desks, dining tables and longer sessions.</li>
<li><strong>1 litre</strong> — larger serve for tables, desks and longer journeys.</li>
</ul>
<h2>Plain or personalised</h2>
<p>The same water goes into both. Choose plain KRYOFALCON bottles for regular supply, or add your own label for events, hospitality and corporate use. The Studio shows the bottle image uploaded for the size you select, with the label in its real proportions.</p>
<h2>Ordering</h2>
<p>Orders are placed in cartons. The carton calculator shows how many bottles a carton holds for each size and the minimum order quantity. Pricing, carton configuration and freight are always confirmed in a written quotation before production.</p>
<p><a href="/bottle-sizes">See bottle sizes</a> · <a href="/studio">Open the Design Studio</a></p>',
       meta_description = 'Explore KRYOFALCON packaged drinking water — 200 ml, 250 ml, 500 ml, 750 ml and 1 litre bottles for retail, corporate supply and events.'
 WHERE id = 3 AND content LIKE '%Three launch sizes%';

UPDATE website_pages
   SET summary          = '200 ml • 250 ml • 500 ml • 750 ml • 1 litre — each with its own label proportions.',
       hero_subtitle    = '200 ml • 250 ml • 500 ml • 750 ml • 1 litre — each with its own label proportions.',
       meta_description = 'KRYOFALCON bottle sizes: 200 ml, 250 ml, 500 ml, 750 ml and 1 litre packaged drinking water with proportionate label designs.',
       content = '<h2>Official sizes</h2>
<p>We launch with five sizes. Additional sizes can be added by the admin at any time — no code changes required.</p>
<h2>Which size to choose</h2>
<ul>
<li><strong>200 ml</strong> — the smallest serve: welcome trays, conference water stations and gift packs.</li>
<li><strong>250 ml</strong> — compact single-serve bottle for events, schools and short meetings.</li>
<li><strong>500 ml</strong> — restaurant tables, office desks, meetings and travel.</li>
<li><strong>750 ml</strong> — mid-size serve for desks, dining tables and longer sessions.</li>
<li><strong>1 litre</strong> — hotel rooms, reception areas, long meetings and shared spaces.</li>
</ul>
<h2>Label proportions</h2>
<p>Each size carries its own proportionately designed vertical label so the branding reads correctly at every scale. Exact print dimensions (in mm) are confirmed with the printer before production — they are never guessed.</p>
<h2>Cartons and quantity</h2>
<p>Every size has its own carton quantity, set by our team in Admin. The carton calculator uses that value to convert bottles into cartons and to check the minimum order. Never assume that two sizes pack the same way.</p>
<p><a href="/products">View products</a> · <a href="/enquiry?type=bulk">Ask about a size</a></p>'
 WHERE id = 4 AND content LIKE '%We launch with three sizes%';
