'use strict';
/**
 * Drinking Water Knowledge Centre — original educational articles.
 *
 * Every article explains general, publicly documented practice (label rules,
 * treatment steps, storage, recycling). None of them claims a certification,
 * a laboratory result or a company achievement, and none describes the
 * KRYOFALCON plant in detail — that copy belongs on the facility page once the
 * owner confirms it. The owner can edit, unpublish or delete every article in
 * Admin → Knowledge Centre.
 */

const CATEGORIES = [
  ['Water Basics', 'water-basics', 'What is in drinking water, how it is treated and what the numbers on a report mean.', 10],
  ['Labels & Packaging', 'labels-and-packaging', 'How packaged water is labelled, what each line means, and how label artwork is prepared for print.', 20],
  ['Storage & Handling', 'storage-and-handling', 'How to keep sealed bottles in good condition from delivery to the last bottle.', 30],
  ['Sustainability', 'sustainability', 'Recycling, refill habits and what happens to a bottle after it is empty.', 40],
  ['Buying Guides', 'buying-guides', 'Practical planning for events, offices, hotels and institutions that order water in volume.', 50],
];

const ARTICLES = [
  {
    slug: 'how-to-read-a-packaged-water-label',
    category: 'labels-and-packaging',
    title: 'How to read a packaged drinking water label',
    summary: 'A label carries more than a brand name. This guide explains each line — net quantity, licence number, batch code, packing date and storage advice — and why it matters.',
    readMinutes: 6,
    metaDescription: 'Learn what each line on a packaged drinking water label means: net quantity, FSSAI licence number, BIS mark, batch code, packing date and storage instructions.',
    body: `
<p>Most people look at a water bottle for two seconds: brand, price, size. A label is designed for exactly that glance. But the same label also carries the information that tells you whether the bottle is compliant, when it was packed and how it should be stored. Learning to read it takes less than a minute.</p>

<h2>1. The product name and category</h2>
<p>In India, "packaged drinking water" is a defined food category. It is treated water, packaged in a sealed container. It is not the same product as "natural mineral water", which must come from a protected underground source and meet a separate standard. The two categories have different rules, so the label should say clearly which one you are holding.</p>

<h2>2. Net quantity</h2>
<p>This is the volume of water inside the sealed bottle, written in millilitres or litres. It is a legal declaration, not a marketing number. When you compare prices across suppliers, compare cost per litre rather than cost per bottle — carton counts differ between brands.</p>

<h2>3. The licence number</h2>
<p>A food business that manufactures or sells packaged drinking water must hold an FSSAI registration or licence, and the number is printed on the label. The number format starts with a digit that shows the licence type. A very small unit may hold a basic registration; a larger manufacturing operation holds a state or central licence. If a label has no licence number at all, treat that as a warning sign.</p>
<p>Packaged drinking water in India also falls under the Bureau of Indian Standards. The applicable Indian Standard is IS 14543, and a manufacturer needs a BIS licence to use the standard mark. Confirm the current position with the manufacturer if you are buying in volume — requirements change, and a mark on a label is only useful if it is genuine.</p>

<h2>4. Manufacturer, packer and marketer</h2>
<p>These three roles can belong to different companies. The label must identify who made the water and where. If a brand is bottled by a third party, that is normal and legal — but the address on the label should point to the plant that actually filled the bottle. This matters when you need to trace a batch.</p>

<h2>5. Batch code and packing date</h2>
<p>The batch code identifies the production run, and the packing date says when the bottle was filled. Together they make traceability possible: if a customer reports a problem, the manufacturer can pull the records for that run. Large buyers should ask for the batch code on the delivery note as well as on the label.</p>

<h2>6. Best before</h2>
<p>Packaged water is not sterile forever. The bottle, the cap and the seal are food-contact materials, and the water inside is affected by heat and light over time. The best-before period is set by the manufacturer based on the packaging and storage conditions it has tested. Rotate stock so that older cartons leave the store first.</p>

<h2>7. Storage instructions</h2>
<p>Typical advice is to store the bottle in a cool, dry place away from direct sunlight and strong odours, and away from chemicals such as cleaning agents or fuel. Plastic is not a perfect barrier. A bottle stored beside paint thinner in a closed room can pick up odour, and a bottle left in a hot vehicle can be unpleasant to drink even if it is still within its date.</p>

<h2>8. Recycling information</h2>
<p>Most water bottles are made of PET, marked with the resin code 1 inside a triangle. The mark is a guide for the waste collector, not a promise that the bottle will be recycled in your area. Empty it, crush it if your collection system asks for that, and put it in the dry-waste stream.</p>

<h2>What a label cannot tell you</h2>
<p>A label cannot prove water quality on its own. Quality comes from routine testing of the water and of the packaging, recorded batch by batch. If you buy water for a hospital, a factory canteen or a large event, ask the supplier for the current test summary and check that the batch codes on the delivery match the records. A label is the first page of the story, not the whole document.</p>

<p><em>This article is general information, not legal advice. Label requirements change; confirm the current rules with FSSAI and BIS before printing artwork.</em></p>`,
  },
  {
    slug: 'tds-and-minerals-in-drinking-water',
    category: 'water-basics',
    title: 'TDS and minerals in drinking water: what the numbers mean',
    summary: 'Total dissolved solids is one of the most quoted and least understood water numbers. Here is what TDS measures, what it does not measure, and how to judge a water report.',
    readMinutes: 7,
    metaDescription: 'What total dissolved solids (TDS) actually measures, how it differs from hardness and conductivity, and how to read a drinking water test report without guessing.',
    body: `
<p>Ask ten people what makes water "good" and several will mention TDS. The number is repeated on purifier displays, in shop conversations and in marketing copy. It is a useful measurement, but it answers a narrower question than most people assume.</p>

<h2>What TDS measures</h2>
<p>Total dissolved solids is the total concentration of dissolved material in water — minerals such as calcium, magnesium, sodium and potassium, plus bicarbonate, chloride, sulphate and small amounts of other substances. It is usually expressed in milligrams per litre (mg/L), which is the same as parts per million for water at normal temperatures.</p>
<p>Crucially, TDS is a sum. It does not tell you which minerals are present, in what proportion, or whether anything harmful is included. Two samples can read 300 mg/L and be very different in composition.</p>

<h2>How it is measured</h2>
<p>The laboratory reference method evaporates a filtered sample and weighs what remains. Handheld meters do something different: they estimate TDS from electrical conductivity, because dissolved salts carry current. That estimate is quick and useful for a trend, but it is not the same as the laboratory result. If a supplier quotes a TDS number, ask how it was measured.</p>

<h2>Typical ranges</h2>
<p>Groundwater in different parts of India varies widely. Some areas run below 200 mg/L; others exceed 1,000 mg/L because of the geology and because of what the water passes through on the way. Reverse osmosis removes most dissolved solids, so RO-treated water is usually low in TDS — often below 100 mg/L unless minerals are added back.</p>
<p>Very low TDS is not automatically better. Water with almost no minerals tastes flat, and some treatment standards require a minimum mineral content or a stabilised pH. The right target is a balanced, consistently tested product, not the lowest possible number.</p>

<h2>TDS is not the same as hardness</h2>
<p>Hardness measures calcium and magnesium specifically, usually as calcium carbonate. Hard water leaves scale in kettles and on taps. A sample can be hard and still have a moderate TDS; a soft sample can carry a lot of sodium. The two numbers overlap but are not interchangeable.</p>

<h2>What TDS does not cover</h2>
<p>The most important safety parameters in drinking water are invisible to a TDS meter: microbiological contamination, nitrate, fluoride, arsenic, lead, pesticide residues and disinfection by-products. A bottle can read a comfortable 120 mg/L and still fail on microbiology. This is why a real water report lists many parameters, not one.</p>

<h2>How to read a water test report</h2>
<ol>
<li><strong>Check the date and the batch.</strong> A report from last year says nothing about this month's production.</li>
<li><strong>Check the laboratory.</strong> Reputable reports come from an accredited laboratory and carry the sample details.</li>
<li><strong>Read the parameters, not only the summary.</strong> Look at microbiological results, pH, nitrate, fluoride and heavy metals.</li>
<li><strong>Compare against the applicable standard</strong> rather than against a competitor's marketing number.</li>
<li><strong>Look for repeatability.</strong> One good report is a snapshot. A routine testing programme is evidence.</li>
</ol>

<h2>Practical takeaway</h2>
<p>If you are choosing a supplier for an office, a hotel or a hospital, ask three questions: which laboratory tested the water, how often each batch is tested, and whether you can see the reports. A supplier who answers those questions with documents is more useful than one who quotes a single impressive number.</p>

<p><em>General information only. Acceptable limits are set by the applicable Indian Standard and by FSSAI regulations; always test against the current published limits.</em></p>`,
  },
  {
    slug: 'how-packaged-drinking-water-is-treated',
    category: 'water-basics',
    title: 'How packaged drinking water is treated, step by step',
    summary: 'A plain-language walkthrough of the treatment stages used in a packaged drinking water plant, from raw water intake to the sealed cap, and what each stage is for.',
    readMinutes: 8,
    metaDescription: 'Understand the treatment stages used in packaged drinking water plants: filtration, activated carbon, reverse osmosis, disinfection, ozonation and aseptic filling.',
    body: `
<p>Water that goes into a sealed bottle has usually passed through a series of treatment stages. The exact sequence differs between plants and depends on the raw water, but the purpose of each stage is consistent. This article explains the common stages in plain language. It is a general description of industry practice, not a diagram of any one plant.</p>

<h2>1. Raw water intake and storage</h2>
<p>Water arrives from a borewell, a municipal supply or a tanker and is stored in stainless steel or food-grade tanks. At this stage the plant checks basic parameters and protects the water from contamination: covered tanks, clean surroundings, no open storage.</p>

<h2>2. Pre-filtration</h2>
<p>Sand and multimedia filters remove suspended particles, silt and turbidity. A cartridge filter with a fine mesh follows, catching smaller particles before they reach the membrane. Clean pre-filtration protects everything downstream.</p>

<h2>3. Activated carbon</h2>
<p>Activated carbon adsorbs chlorine, organic compounds and many taste and odour substances. It improves flavour and protects reverse osmosis membranes from chlorine damage. Carbon beds are replaced on a schedule, because a saturated bed stops working and can become a growth surface.</p>

<h2>4. Reverse osmosis</h2>
<p>High pressure pushes water through a semi-permeable membrane that rejects most dissolved salts, heavy metals and larger molecules. RO is very effective at reducing TDS, but it also removes minerals, and it produces reject water that must be managed. Plants usually recover part of that reject stream and discharge the rest responsibly.</p>

<h2>5. Mineral dosing and pH adjustment</h2>
<p>Because RO leaves water flat and slightly acidic, many plants add a controlled mineral blend and adjust pH so the finished water tastes balanced and stays stable in the bottle. The dose is small and is recorded.</p>

<h2>6. Disinfection</h2>
<p>Ozone or ultraviolet light is used to inactivate microorganisms. Ozone is common because it leaves no strong residual taste and it also sanitises the filling line. UV is used where a residual is not wanted. The choice affects how the water behaves during storage, so it is part of product design, not an afterthought.</p>

<h2>7. Micron filtration before filling</h2>
<p>A final absolute filter — often 0.2 or 0.45 micron — catches any particles or organisms that survived earlier stages. This filter sits as close to the filling head as practical.</p>

<h2>8. Bottle and cap preparation</h2>
<p>Preforms are blown into bottles on site or delivered ready-made. Either way, bottles are rinsed with treated water and caps are sanitised before capping. The filling area is a controlled zone: filtered air, restricted entry, cleaned surfaces and staff in protective clothing.</p>

<h2>9. Filling, capping and coding</h2>
<p>The bottle is filled to its declared volume, capped immediately and coded with a batch number and packing date. Modern lines check fill level, cap torque and seal integrity. A bottle that fails the check is rejected automatically.</p>

<h2>10. Shrink wrapping and storage</h2>
<p>Cartons are wrapped, labelled and moved to a dry, shaded warehouse. Finished goods are stored off the floor and away from chemicals, and dispatched on a first-in, first-out basis.</p>

<h2>What makes the difference between plants</h2>
<p>Two plants can use the same list of stages and produce very different results. The difference is in the discipline: how often membranes and carbon beds are replaced, whether filters are monitored, whether the line is sanitised on schedule, whether every batch is tested and whether the records are honest. Equipment is visible; discipline is not. That is why buyers ask for documents.</p>

<h2>Questions worth asking a supplier</h2>
<ul>
<li>Which treatment stages are used, and what is monitored at each stage?</li>
<li>How often are RO membranes and carbon beds replaced?</li>
<li>Is every batch tested, or only periodic samples?</li>
<li>Which laboratory tests the water, and can I see a recent report?</li>
<li>How is the filled bottle protected between filling and dispatch?</li>
</ul>

<p><em>General information about industry practice. Any specific process, licence or test result must be confirmed in writing by the manufacturer.</em></p>`,
  },
  {
    slug: 'storing-water-bottles-safely',
    category: 'storage-and-handling',
    title: 'Storing water bottles safely: a practical checklist',
    summary: 'Heat, sunlight, odours and stacking decide how a bottle tastes when it is opened. A short, practical guide for homes, offices, kitchens and warehouses.',
    readMinutes: 5,
    metaDescription: 'How to store packaged drinking water correctly: temperature, sunlight, odours, stacking limits, rotation and what to check before serving a bottle.',
    body: `
<p>Sealed water is protected, not invincible. The bottle, the cap and the seal are food-contact plastics, and they respond to heat, light and the air around them. Good storage is cheap and it prevents most complaints.</p>

<h2>Keep it cool</h2>
<p>Heat speeds up the movement of substances between packaging and water, and it encourages condensation inside cartons. A shaded storeroom below about 30 °C is a realistic target in most Indian cities. Avoid roofs, tin sheds and the top of a delivery vehicle.</p>

<h2>Keep it out of sunlight</h2>
<p>Direct sun heats the bottle unevenly and, over weeks, affects taste. Store cartons away from windows and never leave loose bottles on a sunny ledge for long periods.</p>

<h2>Keep it away from odours</h2>
<p>Plastic is not a perfect barrier. Bottles stored beside paint, thinner, pesticides, detergents, fuel or strong cleaning chemicals can absorb odour. This is the single most common avoidable cause of "the water smells" complaints in kitchens and godowns.</p>

<h2>Do not store water with chemicals — ever</h2>
<p>Food and non-food items must be separated. If your storeroom also holds cleaning supplies, use a separate rack or, better, a separate room. This is a basic hygiene rule and it also protects you during an inspection.</p>

<h2>Stack within limits</h2>
<p>Shrink-wrapped cartons can be stacked, but the bottom layer deforms under too much weight, and a deformed bottle can leak at the cap. Follow the manufacturer's stacking guidance, keep cartons off the floor on pallets, and do not push stacks against walls where air cannot move.</p>

<h2>Rotate stock</h2>
<p>Use first-in, first-out. Put new deliveries behind older cartons and check the packing date when you receive a delivery. If a carton has been sitting for months, open one bottle and smell and taste it before serving it to guests.</p>

<h2>Handle the cap with care</h2>
<p>A cap that has been dropped, twisted or pressed can lose its seal even if the ring is intact. Do not carry bottles by the cap, and do not stack loose bottles on their sides for long periods.</p>

<h2>Before serving</h2>
<ul>
<li>Check that the seal ring is unbroken and the cap is tight.</li>
<li>Look at the water: it should be clear, with no floating particles.</li>
<li>Smell it. A chemical or musty odour means do not serve it.</li>
<li>Keep the batch code from the carton. If a guest reports a problem, that code is what the supplier needs.</li>
</ul>

<h2>For warehouses and large buyers</h2>
<p>Record the delivery date and batch code for every consignment. Keep the oldest stock at the front of the picking route. Set a simple temperature check for the storeroom, and keep cleaning chemicals in a locked, separate area. If you supply hospitals or food service, these records are part of your own audit trail, not just the bottler's.</p>

<p><em>General handling guidance. Always follow the storage instructions printed on the pack and the advice of your supplier.</em></p>`,
  },
  {
    slug: 'recycling-pet-water-bottles',
    category: 'sustainability',
    title: 'What happens to a water bottle after you finish it',
    summary: 'PET is one of the most recycled plastics in the world, but only if the bottle reaches the right stream. Here is how the recycling chain works and how to make your bottle count.',
    readMinutes: 6,
    metaDescription: 'How PET water bottles are recycled, what the resin code means, how to prepare a bottle for collection, and why cap-on recycling and clean dry waste matter.',
    body: `
<p>A one-litre water bottle weighs roughly 12 to 20 grams. That is light, which is good for transport, and it is also why a bottle that is not recycled is a small but permanent loss of a useful material. PET is recyclable, and in India a large informal network already collects most of it. The chain works better when the bottle arrives clean and separated.</p>

<h2>What PET is</h2>
<p>Most clear water bottles are made of polyethylene terephthalate, marked with resin code 1. It is strong, transparent, food-safe when manufactured correctly, and it can be remelted and re-formed. Recycled PET is used for new bottles (where food-contact rules allow), fibres for clothing, strapping, sheets and automotive parts.</p>

<h2>How the recycling chain works</h2>
<ol>
<li><strong>Collection.</strong> Households and businesses separate dry waste; collectors and kabadiwalas buy it; municipal systems pick it up.</li>
<li><strong>Sorting.</strong> Bottles are separated from other plastics by material and colour. A bottle mixed with PVC or with leftover liquid contaminates the batch.</li>
<li><strong>Washing and flaking.</strong> Bottles are de-labelled, washed and shredded into flakes.</li>
<li><strong>Pelletising.</strong> Flakes are melted and cut into pellets that manufacturers can use as raw material.</li>
<li><strong>New product.</strong> Pellets become fibre, sheet or new packaging depending on quality.</li>
</ol>

<h2>How to prepare a bottle</h2>
<ul>
<li>Empty it completely. Leftover water makes the bag heavy and causes mould.</li>
<li>Remove any straw, cling film or non-plastic add-on.</li>
<li>Crush it if your collector prefers compressed volume; leave it whole if your system sorts by shape.</li>
<li>Keep the cap on or off according to local guidance — caps are a different plastic and some systems collect them separately.</li>
<li>Do not mix bottles with wet waste or with hazardous items.</li>
</ul>

<h2>Reuse: handle with care</h2>
<p>Refilling a single-use bottle a few times at home is common, but it is not a long-term solution. The bottle is designed for one filling, the narrow neck is hard to clean properly, and repeated washing scratches the surface where bacteria can settle. If you want a refillable bottle, use one designed and sold for that purpose.</p>

<h2>What businesses can do</h2>
<p>If you order water in volume, you have more influence than a household. Ask your supplier whether cartons, shrink film and bottles are taken back or channelled to a recycler. Set up a dry-waste point in the office or kitchen with clear labels. Keep a record of how much is collected — it makes the effort visible and it satisfies buyers who ask about waste handling.</p>

<h2>What to avoid claiming</h2>
<p>Recycling is not a licence to use more plastic. A bottle that is collected still costs energy to reprocess. The honest sequence is: reduce unnecessary packaging, reuse where it is genuinely safe, recycle what remains, and describe all of it accurately. Any environmental claim on a label or a website should be something you can document.</p>

<p><em>General information. Local collection rules differ by city and by municipal body; follow the guidance where you live.</em></p>`,
  },
  {
    slug: 'planning-water-for-an-event',
    category: 'buying-guides',
    title: 'Planning water for an event: a simple quantity guide',
    summary: 'How to estimate bottle quantities for a wedding, conference or launch, when to order 250 ml instead of 500 ml, and what to confirm with the supplier before the date.',
    readMinutes: 6,
    metaDescription: 'A practical guide to estimating packaged drinking water for weddings, conferences and events: quantity per guest, bottle size choice, timing and supplier questions.',
    body: `
<p>Running out of water at an event is embarrassing. Over-ordering is expensive and leaves you with cartons to store. The good news is that a rough estimate is easy, and a supplier can help you refine it once you have the guest count and the schedule.</p>

<h2>Start with a per-guest estimate</h2>
<p>A common planning figure is one 500 ml bottle per guest for a short function of two to three hours, plus a margin for staff, late arrivals and spillage. For a longer event with a meal, plan for two bottles per guest or one litre per guest. For outdoor events in summer, add another 30 to 50 per cent.</p>
<p>These are planning figures, not rules. Ceremonies with continuous service, dancing or long speeches use more water than a seated lunch.</p>

<h2>Choose the size that fits the moment</h2>
<ul>
<li><strong>250 ml</strong> — welcome trays, conference desks, school events, gift hampers. It is finished before it goes warm.</li>
<li><strong>500 ml</strong> — the workhorse for dinners, meetings and general guest use.</li>
<li><strong>1 litre</strong> — tables with shared service, back-of-house staff, long outdoor programmes.</li>
</ul>
<p>Mixing sizes is normal. Many events use 250 ml for the welcome and 500 ml for the meal.</p>

<h2>Count the people you forget</h2>
<p>Guests are only part of the number. Add caterers, decorators, photographers, drivers, security and volunteers. A practical approach is to add 10 to 15 per cent to the guest count before you calculate bottles.</p>

<h2>Order lead time</h2>
<p>Plain bottles can usually be supplied quickly. Custom-labelled bottles need design approval and printing time, so plan earlier — especially for a date in the wedding or conference season. Ask for the production and delivery schedule in writing, and keep a buffer before the event rather than on the day.</p>

<h2>Custom labels: what to send</h2>
<p>For a custom label you will normally need the names, the date, any logo or photograph, and a colour direction. Send print-ready artwork if you have it; if not, the supplier's design team can build a label from your text. Approve a proof before printing — spelling mistakes on 400 bottles are expensive.</p>

<h2>Delivery and storage at the venue</h2>
<p>Confirm where the cartons will be unloaded, who will receive them, and where they will be stored. Avoid a store room next to the kitchen's cleaning chemicals, and avoid direct sun. If the venue is hot, ask for delivery on the morning of the event rather than two days before.</p>

<h2>Questions to ask the supplier</h2>
<ul>
<li>What is the minimum order for this bottle size, and what is the price per carton?</li>
<li>How many bottles are in a carton?</li>
<li>What is the lead time for a custom label, including proof approval?</li>
<li>What happens if the event date changes?</li>
<li>Can you deliver to the venue, and at what charge?</li>
<li>Can I see a sample bottle before I confirm?</li>
</ul>

<h2>A simple worksheet</h2>
<p>Guests + 15 per cent staff = total people. Total people × bottles per person = bottles needed. Bottles needed ÷ bottles per carton = cartons, rounded up. Add 5 per cent spare. That number is your order, and it is worth writing on the quotation so both sides order the same thing.</p>

<p><em>Planning guidance only. Actual consumption varies with weather, programme length and service style.</em></p>`,
  },
  {
    slug: 'water-supply-for-offices-and-hospitality',
    category: 'buying-guides',
    title: 'Choosing a water supplier for offices, hotels and institutions',
    summary: 'What to check before you sign a regular supply contract: documents, delivery reliability, invoicing, storage support and the questions that separate a supplier from a vendor.',
    readMinutes: 7,
    metaDescription: 'How offices, hotels, hospitals and institutions should evaluate a packaged drinking water supplier: documents, delivery reliability, pricing structure and service.',
    body: `
<p>A one-off bottle purchase is simple. A regular supply contract is not. Once water is part of your daily operation, the supplier becomes part of your service quality and, in a hospital or food business, part of your compliance record. These are the areas worth checking before you commit.</p>

<h2>1. Documents</h2>
<p>Ask for the licence and registration documents that apply to the supplier's operation, and check that the address on them matches the plant that fills your bottles. Ask which laboratory tests the water and how often. For institutional buyers, ask for a recent test summary and confirm that batch codes on deliveries match the records.</p>

<h2>2. Delivery reliability</h2>
<p>Ask for the delivery schedule in writing: which days, which time window, and who to call when something goes wrong. A supplier with a smaller fleet but a clear schedule is often better than a large one with no commitment. Ask what happens during a festival week or a transport strike.</p>

<h2>3. Carton configuration and pricing</h2>
<p>Compare price per bottle and price per litre, not price per carton. Confirm carton counts, whether rates include delivery, and how rates change with volume. Ask whether prices are fixed for a period or revised with each order.</p>

<h2>4. Invoicing and payment</h2>
<p>Confirm GST treatment, credit terms and the documents that arrive with each delivery. Your accounts team needs a delivery challan that matches the invoice. Agree in advance how a short delivery or a damaged carton is adjusted.</p>

<h2>5. Storage support</h2>
<p>Good suppliers advise on storage: where to place cartons, how high to stack, how to rotate stock. If your store room is small or hot, say so before the contract. A supplier who understands your space can suggest a delivery frequency that fits it.</p>

<h2>6. Custom labelling</h2>
<p>Hotels, corporate offices and hospitals often want their own identity on the bottle. Ask about minimum quantities for custom labels, proof approval steps and lead time. Keep an approved artwork file on record so repeat orders match exactly.</p>

<h2>7. Complaints and replacement</h2>
<p>Agree a process: who receives a complaint, what evidence is needed (batch code, photograph, sealed sample), and how quickly a replacement is issued. A written process prevents arguments at the counter.</p>

<h2>8. Sustainability questions</h2>
<p>Ask whether the supplier takes back cartons, shrink film or empty bottles for recycling, and whether it can document the route. If sustainability is part of your own reporting, you need a factual answer, not a slogan.</p>

<h2>Red flags</h2>
<ul>
<li>No licence number on the label, or a number that does not match the supplier's documents.</li>
<li>No laboratory reports available on request.</li>
<li>Prices far below the local market with no explanation.</li>
<li>Delivery dates given verbally with no schedule.</li>
<li>Bottles that arrive warm, dusty or stored next to chemicals in the delivery vehicle.</li>
</ul>

<h2>Run a trial</h2>
<p>Before a long contract, place a trial order for one or two weeks. Check the delivery window, the condition of the cartons, the accuracy of the invoice and how the supplier handles one small problem. A trial month tells you more than a brochure.</p>

<p><em>General procurement guidance. Contract terms, licences and testing obligations should be confirmed with your own legal and quality advisers.</em></p>`,
  },
  {
    slug: 'designing-a-label-that-prints-well',
    category: 'labels-and-packaging',
    title: 'Designing a bottle label that prints well',
    summary: 'Why a label that looks perfect on a screen can print badly, and the practical rules for size, safe area, contrast, resolution and proof approval.',
    readMinutes: 7,
    metaDescription: 'Practical label design rules for bottled water: exact label size, bleed and safe area, minimum text size, contrast, image resolution and proof approval steps.',
    body: `
<p>Most label problems are not design problems. They are preparation problems: the artwork was built at the wrong size, the text sat too close to the edge, or the file was approved from a phone screen. A few rules prevent nearly all of them.</p>

<h2>Start from the real label size</h2>
<p>A label is printed at a fixed width and height in millimetres, set by the bottle and the application. Design at that exact size, or at a known multiple of it, and never scale the artwork after approval. If you design at 60 × 100 mm and the printer runs 58 × 98 mm, every element moves.</p>

<h2>Understand bleed and safe area</h2>
<p>Bleed is the extra margin beyond the trim line that lets the background run to the edge after cutting. Safe area is the inner zone where text and logos must stay, because the cut and the curvature of the bottle can clip the edge. Keep important content well inside the safe area; keep backgrounds and decorative colour running into the bleed.</p>

<h2>Respect the curve</h2>
<p>A label wraps around a cylinder. Text near the left and right edges is compressed visually on the bottle, even if it looks correct flat. Place the most important lines — brand and product name — near the centre of the label.</p>

<h2>Use enough contrast</h2>
<p>Thin light text on a pale background disappears under factory lighting and in a photograph. Dark text on a light panel, or light text on a dark panel, reads best. Check the contrast of every combination, including the small legal lines that everyone forgets.</p>

<h2>Keep small text genuinely readable</h2>
<p>Legal and contact lines must be legible, not merely present. Set a minimum size you can read at arm's length on a printed proof, and avoid condensed or decorative fonts for small text. If a line does not fit, shorten the wording instead of shrinking the type.</p>

<h2>Images: resolution and honesty</h2>
<p>Photographs should be at least 300 dots per inch at final print size. An image pulled from a website or a chat app is usually too small and will look soft or blocky. Use images you have the right to print, and never place a photograph of a different bottle on a product label — customers notice.</p>

<h2>Colour expectations</h2>
<p>Screens emit light; ink reflects it. A deep navy on screen will look flatter on paper, and a bright accent can shift. If colour accuracy matters, ask for a printed proof on the actual label material, not a desktop printout.</p>

<h2>Approve a physical proof</h2>
<p>Approve a printed proof at final size, in your hand, in daylight. Check spelling, the phone number, the website, the quantity declaration and the position of every element. Then sign and date the proof and keep a copy. The signed proof is the reference if a print run is disputed.</p>

<h2>A short pre-print checklist</h2>
<ul>
<li>Artwork built at the exact label size in millimetres.</li>
<li>Bleed and safe area applied.</li>
<li>Brand and product name inside the centre zone.</li>
<li>Small text readable at final size.</li>
<li>Every legal line present: net quantity, licence number, manufacturer details, batch and date fields.</li>
<li>No customer phone number, e-mail address or social handle on the label.</li>
<li>Images at 300 dpi and owned or licensed.</li>
<li>Physical proof checked and signed.</li>
</ul>

<p>KRYOFALCON labels also carry a fixed brand band that the customer cannot remove: the falcon mark, "Presented by KRYOFALCON" and the official contact details. It is applied by the system at the correct size, so the artwork you approve is the artwork that prints.</p>`,
  },
];

module.exports = { CATEGORIES, ARTICLES };
