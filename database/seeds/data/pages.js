'use strict';
/**
 * Website page seed content for KRYOFALCON.
 * All copy is original, factual and free of invented licence numbers,
 * certifications or unverifiable claims. Owner can edit everything in Admin.
 */

const P = (title, slug, hero, sub, metaDesc, content, extra = {}) => ({
  title, slug, template: extra.template || 'cms',
  hero_title: hero, hero_subtitle: sub,
  summary: extra.summary || sub,
  // Page-specific titles. The brand descriptor is not repeated in every SEO
  // title; pages override it with extra.metaTitle where a different wording
  // ranks better.
  meta_title: extra.metaTitle || (title.indexOf('KRYOFALCON') >= 0 ? title : `${title} | KRYOFALCON`),
  meta_description: metaDesc,
  meta_keywords: extra.keywords || null,
  content,
  show_in_footer: !!extra.footer,
  sort_order: extra.order || 0,
});

const PAGES = [
  P('Home', 'home', 'KRYOFALCON', 'Premium Packaged Drinking Water • Custom Bottle Branding • B2B Supply',
    'KRYOFALCON — premium packaged drinking water from Aligarh. Custom bottle branding, private label solutions, corporate supply and event bottles with a complete design studio.',
    `<p>KRYOFALCON supplies premium packaged drinking water to hotels, restaurants, offices, institutions and celebrations. Choose a bottle size, add your own label in the Design Studio, approve the artwork, and we produce it to that approved version.</p>
<p>Every order follows a written quotation and a documented workflow: enquiry, design, approval, advance verification, production, quality checks and dispatch.</p>`, { template: 'home', metaTitle: 'KRYOFALCON — Premium Packaged Drinking Water & Custom Bottle Branding', order: 0 }),

  P('About KRYOFALCON', 'about', 'About KRYOFALCON', 'A premium water brand built on purity, precision and presentation.',
    'Learn about KRYOFALCON — our brand philosophy, founder-led vision and commitment to premium packaged drinking water.',
    `<h2>Who we are</h2>
<p>KRYOFALCON is a premium packaged drinking water brand built around a simple promise: <em>Pure by Nature. Safe for You.</em> Our identity — the falcon, the mountains, the ice-blue clarity — reflects that promise on every bottle we produce.</p>
<h2>What we do</h2>
<ul>
<li>Premium packaged drinking water in five sizes: 200 ml, 250 ml, 500 ml, 750 ml and 1 litre.</li>
<li>Custom bottle branding and private label solutions for businesses.</li>
<li>A complete Custom Bottle Design Studio where customers design their own labels.</li>
<li>B2B supply for hotels, hospitals, schools, colleges, corporate offices, dealerships and events.</li>
</ul>
<h2>How we work</h2>
<p>Every order follows a documented workflow: enquiry, design, quotation, advance payment verification, production, quality checks and dispatch. Nothing goes to production without your final design approval.</p>
<h2>Our identity</h2>
<p>Deep navy, metallic gold and ice blue. The falcon emblem. Snow-capped mountains and water splash. Consistent across every bottle, label, document and page — because presentation matters as much as purity.</p>`),

  P('Our Products', 'products', 'Our Products', 'Packaged drinking water engineered for every occasion.',
    'Explore KRYOFALCON packaged drinking water — 200 ml, 250 ml, 500 ml, 750 ml and 1 litre bottles for retail, corporate supply and events.',
    `<h2>Packaged drinking water</h2>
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
<p><a href="/bottle-sizes">See bottle sizes</a> · <a href="/studio">Open the Design Studio</a></p>`, { keywords: 'packaged drinking water, bottled water Aligarh' }),

  P('Bottle Sizes', 'bottle-sizes', 'Bottle Sizes', '200 ml • 250 ml • 500 ml • 750 ml • 1 litre — each with its own label proportions.',
    'KRYOFALCON bottle sizes: 200 ml, 250 ml, 500 ml, 750 ml and 1 litre packaged drinking water with proportionate label designs.',
    `<h2>Official sizes</h2>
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
<p><a href="/products">View products</a> · <a href="/enquiry?type=bulk">Ask about a size</a></p>`),

  P('Customised Bottled Water', 'customised-bottled-water', 'Customised Bottled Water', 'Your name. Your logo. Your message. Our water.',
    'Customised bottled water for businesses, weddings, events and personal celebrations — designed by you in the KRYOFALCON Design Studio.',
    `<h2>Make it yours</h2>
<p>Customised bottled water puts your brand or your event at the centre of the label. Choose the bottle size, then add your business name, personal name, logo, photograph, tagline and event details.</p>
<h2>Who customises bottles</h2>
<ul>
<li>Hotels and restaurants that want their name on the table.</li>
<li>Companies ordering for meetings, launches and gifting.</li>
<li>Families ordering for weddings, birthdays and memorials.</li>
<li>Schools, colleges and clubs ordering for events.</li>
</ul>
<h2>How it works</h2>
<ol>
<li>Open the <a href="/studio">Custom Bottle Design Studio</a>.</li>
<li>Start from a template or a blank label.</li>
<li>Add your branding, upload your logo and preview on a realistic bottle.</li>
<li>Submit for review, approve the final artwork.</li>
<li>We produce after quotation and advance verification.</li>
</ol>
<h2>What we will not print</h2>
<p>We do not print customer phone numbers, email addresses, websites or home addresses on the bottle. We also refuse artwork that infringes another brand or makes a claim we cannot verify. The KRYOFALCON brand band and the legal declarations stay on every label.</p>`, { keywords: 'customised bottled water, personalised water bottles' }),

  P('Private Label Solutions', 'private-label-solutions', 'Private Label Solutions', 'Your brand on every bottle — end to end.',
    'Private label bottled water solutions for distributors, retail brands and institutions wanting their own branded water line.',
    `<h2>Your label, our production</h2>
<p>Private label production lets you offer branded water under your own identity without investing in a plant. We handle manufacturing, filling, labelling and packing to your approved artwork.</p>
<h2>Best suited for</h2>
<ul>
<li>Retail chains and stores launching their own water brand.</li>
<li>Distributors expanding their portfolio.</li>
<li>Hospitals, schools and institutions with campus branding.</li>
<li>Event companies building custom water lines for clients.</li>
</ul>
<h2>Getting started</h2>
<p>Send a distributor or bulk enquiry with your artwork requirements. We share a written quotation with MOQ, carton configuration and delivery terms.</p>`, { keywords: 'private label bottled water, third party water manufacturing' }),

  P('Custom Bottle Design Studio', 'design-studio', 'Custom Bottle Design Studio', 'Design your own label. Preview it on a real bottle. Approve it when it is perfect.',
    'Use the KRYOFALCON Custom Bottle Design Studio to create your own bottle labels with live preview, templates, QR codes and print-ready artwork.',
    `<h2>A complete design studio in your browser</h2>
<p>The Studio runs entirely in your browser — no paid AI services, no design skills required.</p>
<ul>
<li><strong>Bottles &amp; variants</strong> — 200 ml / 250 ml / 500 ml / 750 ml / 1 litre, shapes, cap colours, label formats.</li>
<li><strong>Branding</strong> — business name, personal name, event name, logo upload, optional photograph, tagline, custom text, date &amp; event details, brand colour.</li>
<li><strong>Editing</strong> — front &amp; back labels, fonts, sizes, alignment, logo resize/position, background, borders, decorative motifs, QR and barcode placement, undo/redo, reset.</li>
<li><strong>Preview</strong> — live label preview, realistic bottle mockup for every size, zoom, rotate, front/back.</li>
<li><strong>Saving</strong> — save drafts, keep multiple design versions, download preview, generate print-ready artwork.</li>
<li><strong>Approval</strong> — our team reviews your design; you can request corrections; the approved version is locked for production.</li>
</ul>
<p><a class="btn btn-gold" href="/studio">Open the Studio</a></p>`),

  P('Manufacturing Facility', 'manufacturing-facility', 'Manufacturing Facility', 'Manufacturing information is pending owner confirmation.',
    'KRYOFALCON manufacturing information — facility and process details pending owner confirmation.',
    `<h2>Manufacturing information — verification pending</h2>
<p>The owner has not yet confirmed the facility address, installed machinery, production capacity or certification details for publication. This page does not present unconfirmed operational facts.</p>
<h2>What the Admin Panel records</h2>
<p>The website includes internal production, inventory and batch record fields in the Admin Panel. They are management tools and do not by themselves prove a facility, capacity or certification.</p>
<ul>
<li>Production planning per order with stage-wise history.</li>
<li>Bottle, cap, label and packaging inventory with stock movements.</li>
<li>Rejected stock and wastage fields linked to production records.</li>
<li>Batch record fields maintained in the admin system.</li>
</ul>
<p>Facility address, process details and installed-machine information are published here once confirmed by the owner.</p>`),

  P('Purification Process', 'purification-process', 'Purification Process', 'Treatment details pending owner confirmation.',
    'KRYOFALCON water treatment status — verified treatment stages pending owner confirmation.',
    `<h2>Our treatment approach — verification pending</h2>
<p>KRYOFALCON is positioned as premium packaged drinking water. The owner has not yet supplied the confirmed treatment stages, installed equipment, filter ratings or laboratory reports for publication, so this page does not name any filtration technology as a fact.</p>
<ul>
<li><strong>Source and intake</strong> — source details and raw-water test records are pending owner confirmation.</li>
<li><strong>Filtration and treatment</strong> — the installed stages are published only after the owner confirms the actual process.</li>
<li><strong>Quality checks</strong> — test parameters, laboratory names and batch records are published only from verified documents.</li>
<li><strong>Bottling and packing</strong> — filling, sealing and carton details are confirmed per bottle size in the written quotation.</li>
</ul>
<p>Read <a href="/quality-testing">Quality &amp; Testing</a> for the current evidence status. No unverified purity, mineral, pH or TDS claim is made on this website.</p>`),

  P('Quality & Testing', 'quality-testing', 'Quality & Testing', 'Verified evidence only. Details pending owner confirmation.',
    'KRYOFALCON quality and testing status — verified certificates, test results and treatment details pending owner confirmation.',
    `<h2>Quality and testing status</h2>
<p>No certificate, licence number, laboratory result, mineral composition, pH value, TDS value or medical claim is published here without verified owner documents.</p>
<ul>
<li><strong>Certifications</strong> — FSSAI, BIS or other licence details appear on the Certifications page only after valid documents are supplied.</li>
<li><strong>Treatment process</strong> — installed filtration and disinfection stages are pending owner confirmation.</li>
<li><strong>Batch records</strong> — the Admin Panel has fields for production and quality records. Public batch claims remain off until the owner confirms the operating process.</li>
<li><strong>Complaints</strong> — customer complaints submitted through the website are stored in the Admin Panel for review and response.</li>
</ul>
<p>See <a href="/certifications">Certifications</a> and <a href="/purification-process">Purification Process</a>.</p>`),

  P('Certifications', 'certifications', 'Certifications & Compliance', 'Compliance first. Claims only when verified.',
    'KRYOFALCON compliance approach — FSSAI licensing, applicable standards, legal metrology declarations and editable compliance records.',
    `<h2>Our compliance position (updated as approvals are obtained)</h2>
<p>KRYOFALCON is being brought to market in line with applicable Indian requirements for packaged drinking water. <strong>No licence number or certificate is published until it is actually issued and verified.</strong></p>
<h2>Requirements we work with</h2>
<ul>
<li><strong>FSSAI licensing</strong> — packaged drinking water is treated as a high-risk food category; a manufacturing licence is required before commercial production and sale.</li>
<li><strong>BIS / ISI</strong> — the applicable Indian Standard for packaged drinking water is IS 14543. Note: while the national mandate changed in 2024–26, Uttar Pradesh has separately required BIS certification for packaged water units — confirm current status before production.</li>
<li><strong>Legal Metrology declarations</strong> — net quantity, MRP inclusive of taxes, manufacturer name &amp; address, batch, manufacturing date, best before and consumer care details on the pack.</li>
<li><strong>State &amp; local permissions</strong> — factory/trade licence, pollution control consents and groundwater permissions as applicable.</li>
<li><strong>GST registration</strong> as applicable to the business.</li>
</ul>
<h2>Editable compliance records</h2>
<p>All licence numbers, certificate scans and lab reports are published here once verified. Until verified details are supplied, this page shows placeholders — never invented numbers.</p>`, { footer: true, keywords: 'FSSAI packaged drinking water, IS 14543, water bottle compliance India' }),

  P('Corporate Supply', 'corporate-supply', 'Corporate Supply', 'Branded hydration for offices, meetings and conferences.',
    'Corporate water bottles with your branding — supply for offices, conferences and corporate gifting across Aligarh and NCR.',
    `<h2>Water that works for your brand</h2>
<p>Corporate clients use KRYOFALCON in three ways: plain branded water for daily offices, custom-labelled water for meetings and events, and personalised bottles for gifting and launches.</p>
<h2>Why corporates choose us</h2>
<ul>
<li>Consistent supply with scheduled deliveries.</li>
<li>Your logo on the label, approved by you before production.</li>
<li>250 ml for events, 500 ml for desks, 1 litre for meetings.</li>
<li>Consolidated quotations and invoices for purchase teams.</li>
</ul>
<h2>For a single office or a group</h2>
<p>Share the number of sites, the people at each site and the delivery addresses. We plan the carton quantity per location and confirm the delivery schedule in the quotation. For a conference, send the delegate count and the event date.</p>
<h2>Gifting and launches</h2>
<p>Personalised bottles with a company name, product name or launch date work as a light, useful giveaway. Keep the artwork simple, and approve the final version before the event date.</p>
<p><a href="/enquiry?type=corporate">Request a corporate quotation</a></p>`, { keywords: 'corporate water bottles, office water supply India' }),

  P('Hotels & Restaurants', 'hotels-restaurants', 'Hotels & Restaurants', 'Hospitality-grade presentation on every table.',
    'Hotel water bottles with custom labels for restaurants, hotels, banquets and cafés.',
    `<h2>Presentation your guests notice</h2>
<p>On a dressed table, a generic bottle breaks the spell. KRYOFALCON gives hotels and restaurants a labelled bottle that matches their identity — name, logo, and the quiet premium feel guests expect.</p>
<ul>
<li>Table sizes: 250 ml and 500 ml.</li>
<li>Custom labels with the property name and logo.</li>
<li>Supply for banquets, conferences and room service.</li>
</ul>
<h2>What stays on the label</h2>
<p>Your property name and logo sit alongside the KRYOFALCON brand band and the legal declarations required on a packaged drinking water bottle. Guest-facing contact details for the venue are not printed on the bottle; the front desk and menu already carry them.</p>
<h2>Supply for a full calendar</h2>
<p>Banquet dates, wedding seasons and conference schedules need stock in advance. Share your event calendar with the enquiry and we plan production and delivery around it. Carton quantities, delivery windows and freight are stated on the written quotation.</p>
<p><a href="/enquiry?type=hotel">Request a hospitality quotation</a></p>`, { keywords: 'hotel water bottles, restaurant bottled water branding' }),

  P('Hospitals & Institutions', 'hospitals-institutions', 'Hospitals & Institutions', 'Reliable supply for campuses that never close.',
    'Packaged drinking water supply for hospitals, clinics, institutions and campuses with branded bottle options.',
    `<h2>Dependable supply, documented quality</h2>
<p>Hospitals and institutions need volume, punctuality and records. We supply regular schedules with batch documentation, and offer institutional branding for campus use.</p>
<ul>
<li>Recurring supply contracts with fixed schedules.</li>
<li>Batch and quality documentation on request.</li>
<li>Institution-branded labels for campuses.</li>
</ul>
<h2>Working with purchase teams</h2>
<p>We issue a written quotation with the carton configuration, rate, delivery plan and payment terms. Every delivery carries a reference that matches the quotation, so your stores and accounts records line up.</p>
<h2>Branding for a campus</h2>
<p>Institution name and logo can be added to the label for wards, canteens and events. Contact details of staff or patients are never printed on the bottle. The required legal declarations remain on every label.</p>
<p><a href="/enquiry?type=hospital">Request an institutional quotation</a></p>`, { keywords: 'hospital water supply, institutional bottled water' }),

  P('Schools & Colleges', 'schools-colleges', 'Schools & Colleges', 'Clean hydration for campuses and events.',
    'Bottled water supply for schools and colleges — events, annual functions, sports days and daily campus use.',
    `<h2>For campuses and campus events</h2>
<p>From daily canteen supply to annual functions and sports days, schools and colleges use KRYOFALCON for reliable hydration. Institution name and logo can be added to labels for events.</p>
<h2>Campus supply</h2>
<ul>
<li>Scheduled carton deliveries for canteens and staff rooms.</li>
<li>Bulk packs for examinations, admissions and parent meetings.</li>
<li>Institution-labelled bottles for annual functions and sports days.</li>
</ul>
<h2>Planning a school event</h2>
<p>Count the students, staff and guests, then add a margin for the organising team. Choose the bottle size, convert the total into cartons with the calculator, and submit the design early. Custom printing needs an approved artwork before production.</p>
<p><a href="/enquiry?type=school">Request a school or college quotation</a></p>`, { keywords: 'school water bottles, college event bottled water' }),

  P('Automobile Dealerships', 'automobile-dealerships', 'Automobile Dealerships', 'Showroom-ready water for your customers.',
    'Custom branded water for car dealerships, showrooms and service centres — welcome trays and test-drive bottles.',
    `<h2>Your showroom, your branding</h2>
<p>Dealerships use branded water as a small but remembered part of the customer experience — welcome trays, test drives, service waiting areas and delivery-day handovers.</p>
<ul>
<li>250 ml welcome bottles and 500 ml showroom bottles.</li>
<li>Labels with the dealership name and logo.</li>
<li>Supply for showrooms, workshops and delivery events.</li>
</ul>
<h2>Moments that matter in a showroom</h2>
<p>A branded bottle on the welcome desk and in the delivery-day handover carries the dealership name into the customer's day. The same bottle can be used at service receptions and launch events, so one order covers the whole site.</p>
<h2>Ordering for a dealership group</h2>
<p>If several outlets need stock, list each delivery address in the enquiry. We quote the carton quantity, freight and delivery plan for each location. Artwork is approved before printing, and each outlet can use the same approved label.</p>
<p><a href="/enquiry?type=automobile">Request a dealership quotation</a></p>`, { keywords: 'car dealership bottled water, showroom water bottles' }),

  P('Events & Weddings', 'events-weddings', 'Events & Weddings', 'Every detail of your celebration, personalised.',
    'Wedding water bottles and event bottled water with custom labels — names, dates and photographs on every bottle.',
    `<h2>Celebrations, bottled</h2>
<p>Weddings, receptions, sangeet, haldi, corporate galas and private parties — a personalised bottle becomes a keepsake guests actually hold.</p>
<ul>
<li>Names, dates, photographs and messages on the label.</li>
<li>Wedding &amp; celebration template library in the Studio.</li>
<li>Small and large batches with delivery planning.</li>
</ul>
<h2>Plan the bottles with the guest list</h2>
<p>Count guests for each function, add bottles for family, vendors and the welcome desk, then convert the total into cartons. Keep a small extra for last-minute guests. The calculator rounds up to whole cartons so you know the number that will be packed.</p>
<h2>Timing</h2>
<p>Custom printing needs an approved artwork, so finalise the design before the wedding week. Send the function dates and delivery address with the enquiry, and we confirm the production and delivery plan in writing.</p>
<p><a href="/studio">Design your wedding bottle</a></p>`, { keywords: 'wedding water bottles, event bottled water custom labels' }),

  P('Birthday & Celebration Bottles', 'birthday-celebration', 'Birthday & Celebration Bottles', 'Birthdays, anniversaries and every milestone.',
    'Personalised birthday and celebration water bottles — custom labels with photos, names and dates.',
    `<h2>Milestones worth personalised</h2>
<p>A birthday, an anniversary, a promotion, a new home — celebrate with bottles that carry your moment. Upload a photograph, add the name and date, choose a celebration template and preview it live.</p>
<h2>Ideas that work on a label</h2>
<ul>
<li>The name and the date, set in a large, readable font.</li>
<li>One photograph, cropped to the label area.</li>
<li>A short line — a thank you, a wish or a favourite phrase.</li>
<li>Colours taken from the cake, the decor or the invitation.</li>
</ul>
<h2>Ordering for a party</h2>
<p>Estimate one bottle per guest plus a few extra, choose the bottle size and check the carton count in the calculator. For a small home party, ask us about the minimum order. For a large function, submit the enquiry early so the labels are printed in time.</p>
<p><a href="/studio?category=birthday">Design a celebration bottle</a></p>`),

  P('Memorial & Tribute Bottles', 'memorial-tribute', 'Memorial & Tribute Bottles', 'Respect, remembered with dignity.',
    'Respectful memorial and tribute bottled water — Shraddhanjali labels with names, photographs and remembrance messages.',
    `<h2>A dignified tribute</h2>
<p>For memorial services, remembrance gatherings, condolence meetings and religious memorial events, we offer respectful label designs with dignified typography — including Shraddhanjali layouts.</p>
<ul>
<li>Name, photograph, message and event date on the label.</li>
<li>Quiet, respectful layouts in the memorial and tribute template categories.</li>
<li>Every design remains fully editable and privately reviewed.</li>
</ul>
<h2>Handled with care</h2>
<p>Memorial orders are treated quietly. Designs are reviewed privately, and any correction is discussed with the family or the organiser before printing. We avoid loud colours, heavy effects and wording that was not approved.</p>
<h2>Planning the quantity</h2>
<p>Estimate the number of attendees, add bottles for the family and the organising group, and convert the total into cartons. If the gathering is small, contact us before ordering so we can confirm the minimum quantity.</p>
<p><a href="/studio?category=memorial">Open memorial templates</a></p>`),

  P('Distributor Enquiry', 'distributor-enquiry', 'Distributor Enquiry', 'Grow with us, territory by territory.',
    'Apply to become a KRYOFALCON distributor — territory assignment, wholesale pricing and supply support.',
    `<h2>Distributor programme</h2>
<p>We are building a distribution network across the Aligarh region and beyond. Distributors receive territory mapping, wholesale pricing and supply planning.</p>
<h2>What we expect</h2>
<ul>
<li>Storage space that keeps cartons dry and away from sunlight.</li>
<li>A delivery arrangement for the assigned area.</li>
<li>Regular order planning so stock does not run out.</li>
<li>Correct handling of price and label terms.</li>
</ul>
<h2>What we provide</h2>
<ul>
<li>A written supply plan with carton quantities and rates.</li>
<li>Brand assets for local promotion.</li>
<li>Support on design and private label orders from your area.</li>
</ul>
<p><a class="btn btn-gold" href="/enquiry?type=distributor">Submit distributor enquiry</a></p>`),

  P('Dealer Enquiry', 'dealer-enquiry', 'Dealer Enquiry', 'Retail partnership, simple onboarding.',
    'Apply to become a KRYOFALCON dealer — retail supply with straightforward onboarding and documentation.',
    `<h2>Dealer programme</h2>
<p>Dealers supply retail demand in their local area. Applications are reviewed manually — approval never grants any system or admin privileges.</p>
<h2>Who we look for</h2>
<ul>
<li>Shops, cafés and small outlets with steady footfall.</li>
<li>Sellers who can store cartons in a clean, dry space.</li>
<li>Partners who will keep our pricing and labelling terms.</li>
</ul>
<h2>What happens after you apply</h2>
<ol>
<li>We review the application and the proposed area.</li>
<li>We discuss carton quantities, pricing and delivery.</li>
<li>Terms are confirmed in writing before the first dispatch.</li>
</ol>
<p>An application is not an appointment. Territory is confirmed only in writing.</p>
<p><a class="btn btn-gold" href="/enquiry?type=dealer">Submit dealer application</a></p>`),

  P('Bulk Orders', 'bulk-orders', 'Bulk Orders', 'Volume pricing, written quotations, scheduled delivery.',
    'Bulk orders for packaged drinking water — carton-level pricing, written quotations and planned delivery.',
    `<h2>Ordering in volume</h2>
<p>Bulk orders start with an enquiry: bottle size, quantity, cartons, delivery location and timeline. You receive a written quotation; production begins only after artwork approval and advance verification.</p>
<h2>What the quotation states</h2>
<ul>
<li>Bottle size and price per unit or per carton.</li>
<li>Bottles per carton and the total carton count.</li>
<li>Freight for your PIN code and the estimated delivery days.</li>
<li>Advance amount and the balance due before dispatch.</li>
</ul>
<h2>Before you write to us</h2>
<p>Decide the bottle size, the number of guests or customers you are serving, and the delivery address. If you need custom labels, have your name and logo ready. The carton calculator can convert bottles to cartons for you.</p>
<p><a class="btn btn-gold" href="/enquiry?type=bulk">Request bulk quotation</a></p>`),

  P('Contact', 'contact', 'Contact Us', 'We respond on business days, usually within 24 hours.',
    'Contact KRYOFALCON — phone, WhatsApp, email and enquiry forms for sales, support and bulk orders.',
    `<h2>Talk to us</h2>
<p>Reach us by phone, WhatsApp or email, or send an enquiry and we will call you back. The contact details shown on this page are the current working numbers set by our team.</p>
<h2>What to include in your message</h2>
<ul>
<li>The purpose: hotel, office, event, institution or resale.</li>
<li>The bottle size and approximate quantity in cartons.</li>
<li>The delivery PIN code and required date.</li>
<li>Your artwork, if you already have it.</li>
</ul>
<h2>Support and complaints</h2>
<p>For an order already in progress, keep your reference number ready. Complaints about delivered goods are recorded, checked against the production batch and answered in writing.</p>`),

  P('FAQ', 'faq', 'Frequently Asked Questions', 'Straight answers about designing, ordering and delivery.',
    'Frequently asked questions about KRYOFALCON custom bottles, orders, delivery, design approvals and payments.',
    `<h2>Answers before you order</h2>
<p>The questions below cover design, quantity, delivery, payment and support. Each answer describes what the website and our team actually do, so you can plan before you submit an enquiry.</p>
<h2>Still unsure?</h2>
<p>If your question is not listed, send us a message from the <a href="/contact">contact page</a> or submit an enquiry with your bottle size, quantity and PIN code. We reply on business days, usually within 24 hours.</p>`, { footer: true }),

  P('Privacy Policy', 'privacy-policy', 'Privacy Policy', 'How we collect, use and protect your data.',
    'KRYOFALCON privacy policy — what data we collect, why, and how you can request deletion.',
    `<h2>What we collect</h2>
<p>Information you provide: name, email, phone, company, delivery addresses, designs you create, enquiries and orders. Standard technical data such as IP address and session information for security.</p>
<h2>How we use it</h2>
<ul>
<li>To create your account and verify your email.</li>
<li>To prepare designs, quotations, orders and deliveries you request.</li>
<li>To send order, quotation and design updates by email.</li>
<li>To keep the platform secure and prevent abuse.</li>
</ul>
<h2>We do not</h2>
<ul>
<li>Sell your personal data to third parties.</li>
<li>Store payment card details — payments are verified manually by our team.</li>
<li>Send marketing email without a way to opt out.</li>
</ul>
<h2>Your rights</h2>
<p>Request a copy or deletion of your data by writing to support@kryofalcon.com. Uploaded design files and logos are private to your account.</p>`, { footer: true }),

  P('Terms & Conditions', 'terms-conditions', 'Terms & Conditions', 'The rules that govern use of this site and our supply.',
    'KRYOFALCON terms and conditions — website use, quotations, orders, design approvals and supply terms.',
    `<h2>Use of the website</h2>
<p>You may browse publicly. An account is required to save designs, view quotations and place orders. You are responsible for the accuracy of information and artwork you provide.</p>
<h2>Designs &amp; artwork</h2>
<p>You confirm that logos, photographs and text you upload are yours to use. KRYOFALCON does not accept artwork that infringes third-party rights or contains misleading claims.</p>
<h2>Quotations &amp; orders</h2>
<ul>
<li>Quotations are valid until the stated date and are subject to the stated terms.</li>
<li>An order is confirmed only after quotation acceptance and verification of the 50% advance payment.</li>
<li>Customised production begins only after final artwork approval.</li>
</ul>
<h2>Pricing</h2>
<p>Prices, freight and taxes are as stated in your written quotation. Indicative prices on the website are not offers to sell.</p>`, { footer: true }),

  P('Delivery Policy', 'delivery-policy', 'Delivery Policy', 'Zones, timelines and how freight is charged.',
    'KRYOFALCON delivery policy — service zones from Aligarh, freight calculation and delivery timelines.',
    `<h2>Service area</h2>
<p>Our hub is Aligarh. Our initial service area covers cities within approximately 150 km road distance, plus the Delhi NCR belt, subject to actual transport feasibility. Delivery availability is confirmed per PIN code.</p>
<h2>How freight is calculated</h2>
<ul>
<li>Delivery zone based on PIN code.</li>
<li>Carton count and shipment weight.</li>
<li>Transport type (standard / dedicated).</li>
<li>Loading &amp; unloading, remote-location surcharge, urgent delivery.</li>
</ul>
<p>The online calculator gives an indicative estimate; the final freight appears on your written quotation. PIN codes outside our zones are handled by manual quotation.</p>
<h2>Timelines</h2>
<p>Delivery timelines depend on production schedule and zone; both are stated on your quotation and order.</p>`, { footer: true }),

  P('Cancellation Policy', 'cancellation-policy', 'Cancellation Policy', 'Fair rules for both sides.',
    'KRYOFALCON cancellation policy — cancellation before production, and why custom orders cannot be cancelled once printing starts.',
    `<h2>Before production</h2>
<p>You may request cancellation before production starts. Each request is reviewed against actual commitments (materials arranged, artwork finalised); approved cancellations are refunded net of work already performed.</p>
<h2>Once production starts</h2>
<p>Because bottles are custom-printed for you, <strong>normal cancellation is not accepted once custom printing or production has started</strong>. This is stated on every quotation and order.</p>
<h2>How to request</h2>
<p>Raise a cancellation request from your dashboard or contact support. You receive a written decision.</p>`, { footer: true }),

  P('Refund & Complaint Policy', 'refund-complaint-policy', 'Refund & Complaint Policy', 'Defects, incorrect production and how we make it right.',
    'KRYOFALCON refund and complaint policy — defective goods, incorrect production and resolution timelines.',
    `<h2>Defective or incorrect goods</h2>
<p>If goods are defective, damaged in transit or produced incorrectly against the approved artwork, raise a complaint from your dashboard with photographs. Each complaint is investigated against the production batch and resolved with a written outcome — replacement, credit or refund as appropriate.</p>
<h2>Timelines</h2>
<p>We acknowledge complaints promptly and aim to resolve product complaints within documented investigation cycles; batch-linked complaints may require laboratory checks, for which timelines are shared with you.</p>
<h2>Payment verification</h2>
<p>Payments are verified manually by our team. Uploading a payment screenshot does not, by itself, mark a payment as received — it is confirmed against our records first.</p>`, { footer: true }),

  /* ---------------- SEO landing pages ---------------- */
  P('Packaged Drinking Water', 'packaged-drinking-water', 'Packaged Drinking Water', 'Premium drinking water in 200 ml, 250 ml, 500 ml, 750 ml and 1 litre.',
    'KRYOFALCON packaged drinking water in 200 ml, 250 ml, 500 ml, 750 ml and 1 litre bottles. Verified treatment details pending owner confirmation.',
    `<h2>Packaged drinking water in five sizes</h2>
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
<p>Looking for custom branding? See <a href="/customised-bottled-water">customised bottled water</a> and <a href="/private-label-solutions">private label solutions</a>. For label rules and storage guidance, read the <a href="/knowledge">Knowledge Centre</a>.</p>`, { keywords: 'packaged drinking water Aligarh, bottled water manufacturer UP' }),

  P('Custom Branded Water Bottles', 'custom-branded-water-bottles', 'Custom Branded Water Bottles', 'Your brand, our water, your approval.',
    'Custom branded water bottles for businesses — upload your logo, approve the artwork, receive your branded water.',
    `<h2>Branded water bottles for businesses</h2>
<p>Put your logo, name and identity on a premium water bottle. Our Design Studio previews your design on the actual bottle sizes before anything is printed, and nothing is produced until you approve the final artwork.</p>
<h2>What you can put on the label</h2>
<ul>
<li>Your company, hotel, restaurant, school or event name.</li>
<li>Your logo or supplied artwork, uploaded in the Studio.</li>
<li>A tagline, event date or short message.</li>
<li>A colour scheme that matches your brand.</li>
</ul>
<p>The KRYOFALCON brand band and the legal declarations required on the pack stay on the label. Customer phone numbers, email addresses, websites and home addresses are never printed on the bottle.</p>
<h2>From artwork to delivery</h2>
<ol>
<li>Design the label in the Studio or send us your artwork.</li>
<li>We review the file for print quality and legal space.</li>
<li>You approve the final version in writing.</li>
<li>We print, fill, pack and dispatch against a written quotation.</li>
</ol>
<p><a href="/studio">Start designing</a> • <a href="/enquiry?type=bulk">Request a quotation</a></p>`, { keywords: 'custom branded water bottles, logo water bottles for business' }),

  P('Custom Printed Water Labels', 'custom-printed-water-labels', 'Custom Printed Water Labels', 'Design once, print perfectly.',
    'Custom printed water labels — design your label in the studio, get print-ready artwork and approved production.',
    `<h2>From screen to label</h2>
<p>Design your label in the Studio, generate print-ready artwork scaled to the actual label dimensions confirmed with our printer, and approve the final version. Approved artwork is locked so production matches exactly what you signed off.</p>
<h2>Why label dimensions matter</h2>
<p>A label file made at the wrong size either prints blurred or does not wrap correctly around the bottle. We print from the label size configured for the bottle you order, in millimetres, and keep a safe margin so text is not cut by the trim.</p>
<h2>What makes a good print file</h2>
<ul>
<li>Text kept inside the safe area, away from the trim edge.</li>
<li>Logos supplied at high resolution, not copied from a screenshot.</li>
<li>Colours checked against the approved preview.</li>
<li>No customer contact details, prices or claims that we cannot verify.</li>
</ul>
<p>Need help preparing a file? <a href="/contact">Contact our team</a> before you submit the design.</p>`, { keywords: 'custom printed water labels, water bottle label design' }),

  P('Corporate Water Bottles', 'corporate-water-bottles', 'Corporate Water Bottles', 'Meetings, conferences and daily offices.',
    'Corporate water bottles with company branding for offices, meetings, conferences and corporate gifting.',
    `<h2>Corporate-ready supply</h2>
<p>Branded water for boardrooms, conferences, receptions and gifting. Standard supply or fully custom labels — see our <a href="/corporate-supply">corporate supply</a> page for details.</p>
<h2>Choosing the right size for an office</h2>
<ul>
<li><strong>250 ml</strong> — conference tables, welcome desks and short meetings.</li>
<li><strong>500 ml</strong> — desks, training rooms and long meetings.</li>
<li><strong>1 litre</strong> — reception areas and shared meeting spaces.</li>
</ul>
<h2>For purchase and admin teams</h2>
<p>We issue a written quotation with the carton configuration, unit price, freight and delivery estimate. Invoices and delivery documents carry the same reference number, so your records match ours. Recurring supply can be planned on a fixed schedule.</p>
<p><a href="/enquiry?type=corporate">Request a corporate quotation</a></p>`, { keywords: 'corporate water bottles India, office branded bottled water' }),

  P('Hotel Water Bottles', 'hotel-water-bottles', 'Hotel Water Bottles', 'Branded hospitality hydration.',
    'Hotel water bottles with custom labels for hotels, resorts, banquets and restaurants.',
    `<h2>For hospitality</h2>
<p>Custom-labelled bottled water that matches your hospitality standards — for tables, rooms, banquets and conferences. Details on our <a href="/hotels-restaurants">hotels &amp; restaurants</a> page.</p>
<h2>On the table and in the room</h2>
<p>A labelled bottle is part of the table setting. We print your property name and logo on a label that keeps the KRYOFALCON brand band and the legal declarations intact, so the bottle looks considered rather than generic.</p>
<h2>Supply that fits a hotel calendar</h2>
<p>Banquet dates, wedding seasons and conference schedules need stock in advance. Share your event calendar with the enquiry and we plan production and delivery around it. Carton quantities, delivery windows and freight are stated on the written quotation.</p>
<p><a href="/enquiry?type=hotel">Request a hospitality quotation</a></p>`, { keywords: 'hotel water bottles custom label' }),

  P('Hospital Water Supply', 'hospital-water-supply', 'Hospital Water Supply', 'Scheduled supply with documentation.',
    'Packaged drinking water supply for hospitals and healthcare campuses with batch documentation.',
    `<h2>Healthcare supply</h2>
<p>Scheduled deliveries, batch documentation and institutional branding options for hospitals and clinics. Details on our <a href="/hospitals-institutions">hospitals &amp; institutions</a> page.</p>
<h2>What hospital purchase teams ask for</h2>
<ul>
<li>A written quotation with carton configuration and delivery terms.</li>
<li>Batch and production records linked to each delivery.</li>
<li>A named contact for complaints and replacement requests.</li>
<li>Delivery windows that match ward and OPD timings.</li>
</ul>
<p>Share your required quantity, delivery location and schedule in the enquiry. We confirm availability and the delivery plan in writing before production.</p>
<p><a href="/enquiry?type=hospital">Request an institutional quotation</a></p>`, { keywords: 'hospital water supply bulk bottled water' }),

  P('Wedding Water Bottles', 'wedding-water-bottles', 'Wedding Water Bottles', 'Names, dates and photographs on every bottle.',
    'Wedding water bottles with custom labels featuring the couple’s names, dates and photographs.',
    `<h2>Wedding favour bottles</h2>
<p>Personalised wedding bottles guests keep — designed by you in the Studio with names, dates and photos. See <a href="/events-weddings">events &amp; weddings</a>.</p>
<h2>What to put on the label</h2>
<ul>
<li>The couple's names and the wedding date.</li>
<li>A short message, mantra or thank-you line.</li>
<li>A monogram, motif or engagement photograph.</li>
<li>Colours taken from the invitation or decor palette.</li>
</ul>
<h2>Plan the quantity before the date</h2>
<p>Count guests per function, add bottles for the family, vendors and the welcome desk, then convert the total into cartons. The carton calculator shows how many bottles a carton holds for the size you choose. Custom printing takes time, so approve the artwork well before the event date.</p>
<p><a href="/studio">Design your wedding bottle</a></p>`, { keywords: 'wedding water bottles personalised' }),

  P('Event Water Bottles', 'event-water-bottles', 'Event Water Bottles', 'For galas, launches, fests and private parties.',
    'Event water bottles with custom labels for corporate events, launches, festivals and parties.',
    `<h2>Event branding, bottled</h2>
<p>From product launches to college fests — event-labelled water that carries your identity across the room. See <a href="/events-weddings">events &amp; weddings</a>.</p>
<h2>Events we label for</h2>
<ul>
<li>Corporate conferences, dealer meets and product launches.</li>
<li>College fests, sports days and annual functions.</li>
<li>Exhibitions, trade shows and inauguration ceremonies.</li>
<li>Private parties, anniversaries and community gatherings.</li>
</ul>
<h2>What we need from you</h2>
<p>Send the event name and date, the artwork or logo, the bottle size, the number of guests and the delivery address. We confirm the quantity in cartons, the delivery window and the freight in a written quotation. Artwork is approved before printing.</p>
<p><a href="/enquiry?type=event">Request an event quotation</a></p>`, { keywords: 'event water bottles custom label' }),

  P('Private Label Bottled Water', 'private-label-bottled-water', 'Private Label Bottled Water', 'Your own water line, without a plant.',
    'Private label bottled water manufacturing — your brand, our production, your approved artwork.',
    `<h2>Build your own water line</h2>
<p>Private label production lets retailers, distributors and institutions offer their own branded water. MOQ, carton configuration and delivery terms are set in your written quotation. See <a href="/private-label-solutions">private label solutions</a>.</p>
<h2>What private label includes</h2>
<ul>
<li>Filling and capping in the bottle size you select.</li>
<li>Printing and applying your approved label design.</li>
<li>Carton packing to the configuration stated in the quotation.</li>
<li>Batch records for each production run.</li>
</ul>
<h2>What you must supply</h2>
<ul>
<li>Final label artwork, or a design brief for our team.</li>
<li>Business details for the invoice and delivery documents.</li>
<li>Any regulatory declarations that apply to your own brand.</li>
</ul>
<p>Private label does not transfer our licences to your brand. Confirm the labelling and licensing position for your own product before production. Our team will tell you what we can and cannot print.</p>
<p><a href="/enquiry?type=private-label">Start a private label enquiry</a></p>`, { keywords: 'private label bottled water manufacturing India' }),
];

module.exports = { PAGES };
