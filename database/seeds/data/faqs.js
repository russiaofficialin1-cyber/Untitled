'use strict';
/**
 * FAQ seed content for KRYOFALCON.
 * Answers describe only what the platform and the business actually do.
 * Commercial values (carton counts, rates, MOQ) are read from admin settings
 * on the website, so the wording here points to those settings instead of
 * hardcoding unconfirmed numbers.
 */

const FAQS = [
  ['Getting started', 'How do I design my own bottle?', 'Open the Custom Bottle Design Studio, pick a purpose and a bottle size, then choose a template or start blank. Add your logo, name and text, preview the label on the bottle, save the design and submit it for review. Nothing is printed until you approve the final artwork.'],
  ['Getting started', 'Do I need an account to use the Studio?', 'You can browse the website and open the Studio without an account. An account is needed to save designs, keep versions, view quotations and follow your orders.'],
  ['Getting started', 'Do I need design skills?', 'No. The Studio gives you ready-made templates, colour themes and text fields. You type your details, move elements and check the preview. Our team reviews each file before printing.'],
  ['Getting started', 'Which bottle sizes can I order?', 'The sizes shown on the Bottle Sizes page are the sizes currently enabled for ordering. Each size has its own label dimensions, carton quantity and bottle image. If a size is not listed, it is not open for orders at this time.'],

  ['Designs & Studio', 'Can I correct my design after submitting?', 'Yes. Our team reviews every design and can request corrections. You edit and resubmit until the artwork is approved. The approved version is then locked for production.'],
  ['Designs & Studio', 'Can I upload my own logo or photograph?', 'Yes. Upload a logo or photograph in the Studio. Use a clear, high-resolution file. Small or blurry images print poorly, and our team may ask for a better file before approval.'],
  ['Designs & Studio', 'Can my phone number or email appear on the label?', 'No. Customer phone numbers, email addresses, websites and home addresses are never printed on the bottle. The label carries your name, logo and event details, plus the KRYOFALCON brand band and the required legal declarations.'],
  ['Designs & Studio', 'What happens if my artwork contains contact details?', 'The design is flagged for admin review. Our team removes the contact details before production and tells you what was changed.'],
  ['Designs & Studio', 'Can I keep more than one design?', 'Yes. Saved designs and their versions stay in your account. You can reopen an earlier version, edit it and save it as a new version.'],

  ['Orders & MOQ', 'Is there a minimum order quantity?', 'Yes. The minimum order is set by our team in cartons, not in single bottles. The current minimum is shown in the carton calculator and on your written quotation. If your quantity is below the minimum, the calculator tells you before you submit.'],
  ['Orders & MOQ', 'How many bottles are in a carton?', 'The number of bottles per carton is configured separately for each bottle size. The carton calculator shows the exact count for the size you select. Do not assume that all sizes pack the same way.'],
  ['Orders & MOQ', 'How do I place a custom order?', 'Submit a design or an enquiry with the bottle size, quantity in cartons, delivery PIN code and required date. We review the requirement, confirm the artwork and send a written quotation. Production starts after you accept the quotation, approve the artwork and the advance is verified.'],
  ['Orders & MOQ', 'Can I reorder the same design later?', 'Yes. Open the saved design or the previous order, confirm the quantity and delivery details, and submit a new enquiry. We quote again because rates and delivery charges can change.'],

  ['Cartons & quantity', 'How do I work out how many cartons I need?', 'Enter the total number of bottles you need and the bottle size. The calculator divides the total by the bottles per carton for that size, rounds up to whole cartons, and shows the total bottle quantity and the carton count.'],
  ['Cartons & quantity', 'Why is the carton count higher than I expected?', 'Cartons are packed in whole units. If your bottle count does not divide exactly by the bottles per carton, the last carton is partly filled and the count rounds up.'],
  ['Cartons & quantity', 'Can I mix sizes in one order?', 'Yes, but each size is calculated and packed separately. Send the split in the enquiry so the quotation lists the carton count and price for every size.'],

  ['Delivery & freight', 'Do you deliver to my city?', 'Our hub is Aligarh. Initial coverage covers nearby districts and the Delhi NCR belt, subject to transport feasibility. Enter your PIN code in the delivery calculator to check serviceability and see an estimated charge.'],
  ['Delivery & freight', 'How is delivery charged?', 'Freight depends on the delivery zone for your PIN code, the number of cartons, the transport type and any handling or remote-area charge set by our team. The calculator shows the breakdown, and the final amount appears on your written quotation.'],
  ['Delivery & freight', 'What if my PIN code is not listed?', 'The calculator will ask you to contact us. Send your PIN code and carton quantity through the enquiry form and we confirm whether delivery is possible and what it will cost. We do not promise service to a location that we cannot actually reach.'],
  ['Delivery & freight', 'How long does delivery take?', 'Delivery time depends on the production schedule and the zone. Your quotation states the estimated delivery days for your PIN code. Custom printing adds production time before dispatch.'],

  ['Payments & quotations', 'How does the 50% advance work?', 'After you accept a quotation, you pay 50% of the order value as advance. Our team verifies the payment against our records before production begins. Uploading a payment screenshot alone does not mark the payment as received.'],
  ['Payments & quotations', 'Why does the website show "Price on request"?', 'Prices are set by our team and published on the site. Until a valid price is configured for a product you will see Price on request. We never show a misleading zero price.'],
  ['Payments & quotations', 'Can I pay online by card?', 'No online payment gateway is connected at present. Payments are made through the method stated on your quotation and verified manually by our team.'],
  ['Payments & quotations', 'Is GST included in the quoted price?', 'Your quotation states whether taxes are included and at what rate. Ask before you pay if anything is unclear.'],

  ['Bottles & quality', 'How is the water treated?', 'Source water assessment, filtration, disinfection and quality-testing details are pending owner confirmation. The exact treatment stages are published on the Purification Process page only after the owner confirms them. No specific technology or test result is claimed before that confirmation.'],
  ['Bottles & quality', 'Can I see test reports?', 'Test reports and licence documents are published only after they are issued and verified. The Certifications page lists the documents that are available. We do not publish results we cannot verify.'],
  ['Bottles & quality', 'Will the bottle image match what I receive?', 'The Studio shows the bottle image uploaded for the size you select. If no bottle image has been uploaded for a size, the page shows an image-pending message instead of a substitute bottle.'],

  ['Accounts & privacy', 'Who can see my designs and orders?', 'Only you and our authorised admin team. Designs, uploaded artwork and order details are private to your account. Other customers cannot see them.'],
  ['Accounts & privacy', 'How do I delete my account or data?', 'Write to our support email from the address registered on your account. We confirm the request and remove the data that we are not required to keep for order and tax records.'],
  ['Accounts & privacy', 'Do you send marketing messages?', 'We send order, quotation and design updates by email. Any marketing email includes a way to opt out.'],

  ['Distributors & dealers', 'Do you offer distributor and dealer programmes?', 'Yes. Submit a distributor or dealer enquiry. Applications are reviewed manually, with territory planning and wholesale terms confirmed in writing. Approval does not grant any access to the admin system.'],
  ['Distributors & dealers', 'Can I sell private label water under my own brand?', 'Yes, subject to the minimum order, a written quotation and the labelling position for your own brand. Tell us your requirement in a private label enquiry.'],

  ['Support', 'How do I raise a complaint?', 'Use the complaint form in your account or contact support. Every complaint is recorded, investigated against the production batch and answered in writing with the outcome.'],
  ['Support', 'How fast do you reply?', 'We reply on business days, usually within 24 hours. Complaints about delivered goods are acknowledged first and then investigated.'],
];

module.exports = { FAQS };
