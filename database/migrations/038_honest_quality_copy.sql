-- Remove unconfirmed treatment, testing and facility claims from public copy.
-- The owner has not yet supplied verified filtration technology, lab reports,
-- licence numbers or facility details. Public pages now mark these as pending
-- and never name a specific treatment technology as a KRYOFALCON fact.
-- Guarded: only updates the existing public rows by slug or exact question.

UPDATE website_pages
   SET content = '<h2>Our treatment approach — verification pending</h2>
<p>KRYOFALCON is positioned as premium packaged drinking water. The owner has not yet supplied the confirmed treatment stages, installed equipment, filter ratings or laboratory reports for publication, so this page does not name any filtration technology as a fact.</p>
<ul>
<li><strong>Source and intake</strong> — source details and raw-water test records are pending owner confirmation.</li>
<li><strong>Filtration and treatment</strong> — the installed stages are published only after the owner confirms the actual process.</li>
<li><strong>Quality checks</strong> — test parameters, laboratory names and batch records are published only from verified documents.</li>
<li><strong>Bottling and packing</strong> — filling, sealing and carton details are confirmed per bottle size in the written quotation.</li>
</ul>
<p>Read <a href="/quality-testing">Quality &amp; Testing</a> for the current evidence status. No unverified purity, mineral, pH or TDS claim is made on this website.</p>',
       meta_description = 'KRYOFALCON water treatment status — verified treatment stages pending owner confirmation.'
 WHERE slug = 'purification-process';

UPDATE website_pages
   SET content = '<h2>Quality and testing status</h2>
<p>No certificate, licence number, laboratory result, mineral composition, pH value, TDS value or medical claim is published here without verified owner documents.</p>
<ul>
<li><strong>Certifications</strong> — FSSAI, BIS or other licence details appear on the Certifications page only after valid documents are supplied.</li>
<li><strong>Treatment process</strong> — installed filtration and disinfection stages are pending owner confirmation.</li>
<li><strong>Batch records</strong> — the Admin Panel has fields for production and quality records. Public batch claims remain off until the owner confirms the operating process.</li>
<li><strong>Complaints</strong> — customer complaints submitted through the website are stored in the Admin Panel for review and response.</li>
</ul>
<p>See <a href="/certifications">Certifications</a> and <a href="/purification-process">Purification Process</a>.</p>',
       meta_description = 'KRYOFALCON quality and testing status — verified certificates, test results and treatment details pending owner confirmation.'
 WHERE slug = 'quality-testing';

UPDATE website_pages
   SET content = '<h2>Manufacturing information — verification pending</h2>
<p>The owner has not yet confirmed the facility address, installed machinery, production capacity or certification details for publication. This page does not present unconfirmed operational facts.</p>
<h2>What the Admin Panel records</h2>
<p>The website includes internal production, inventory and batch record fields in the Admin Panel. They are management tools and do not by themselves prove a facility, capacity or certification.</p>
<ul>
<li>Production planning per order with stage-wise history.</li>
<li>Bottle, cap, label and packaging inventory with stock movements.</li>
<li>Rejected stock and wastage fields linked to production records.</li>
<li>Batch record fields maintained in the admin system.</li>
</ul>
<p>Facility address, process details and installed-machine information are published here once confirmed by the owner.</p>',
       meta_description = 'KRYOFALCON manufacturing information — facility and process details pending owner confirmation.'
 WHERE slug = 'manufacturing-facility';

UPDATE website_pages
   SET content = '<h2>Packaged drinking water in five sizes</h2>
<p>KRYOFALCON offers premium packaged drinking water in 200 ml, 250 ml, 500 ml, 750 ml and 1 litre bottles for retail, institutional and event supply. Prices, MOQ and carton quantities are confirmed in a written quotation.</p>
<h2>How the water is treated</h2>
<p>The owner has not yet supplied the verified treatment stages, filter specifications or test reports for publication. This website does not claim any specific filtration or disinfection technology until the owner confirms the actual process. See <a href="/purification-process">Purification Process</a> for the current status.</p>
<h2>Where the bottles go</h2>
<ul>
<li><strong>Hospitality</strong> — tables, rooms, banquets and conferences.</li>
<li><strong>Business</strong> — offices, meeting rooms, reception areas and events.</li>
<li><strong>Institutions</strong> — schools, colleges, hospitals and campuses.</li>
<li><strong>Celebrations</strong> — weddings, receptions and private functions.</li>
</ul>
<h2>Buying packaged drinking water from us</h2>
<p>Send an enquiry with the bottle size, approximate quantity and delivery PIN code. We reply with a written quotation that states the carton configuration, price, freight and delivery estimate. Production starts only after you approve the artwork and the advance payment is verified.</p>
<p>Looking for custom branding? See <a href="/customised-bottled-water">customised bottled water</a> and <a href="/private-label-solutions">private label solutions</a>. For label rules and storage guidance, read the <a href="/knowledge">Knowledge Centre</a>.</p>',
       meta_description = 'KRYOFALCON packaged drinking water in 200 ml, 250 ml, 500 ml, 750 ml and 1 litre bottles. Verified treatment details pending owner confirmation.'
 WHERE slug = 'packaged-drinking-water';

UPDATE faqs
   SET answer = 'Source water assessment, filtration, disinfection and quality-testing details are pending owner confirmation. The exact treatment stages are published on the Purification Process page only after the owner confirms them. No specific technology or test result is claimed before that confirmation.'
 WHERE question = 'How is the water treated?';

UPDATE products
   SET description = '<p>Compact 200 ml KRYOFALCON packaged drinking water bottle for meetings, banquet rounds, hospitality and events. The clear bottle carries a fitted label. Pricing, MOQ and carton quantity are confirmed in your written quotation.</p>'
 WHERE slug = 'kryofalcon-water-200ml'
   AND (description IS NULL OR description = '');

UPDATE products
   SET description = '<p>Taller 750 ml KRYOFALCON packaged drinking water bottle for dining tables, guest rooms and longer events. The clear bottle carries a fitted label. Pricing, MOQ and carton quantity are confirmed in your written quotation.</p>'
 WHERE slug = 'kryofalcon-water-750ml'
   AND (description IS NULL OR description = '');
