-- Page hero subtitles and summaries for the three pages whose treatment,
-- testing and facility facts are still pending owner confirmation.
UPDATE website_pages
   SET hero_subtitle = 'Treatment details pending owner confirmation.',
       summary = 'Treatment details pending owner confirmation.'
 WHERE slug = 'purification-process';

UPDATE website_pages
   SET hero_subtitle = 'Verified evidence only. Details pending owner confirmation.',
       summary = 'Verified evidence only. Details pending owner confirmation.'
 WHERE slug = 'quality-testing';

UPDATE website_pages
   SET hero_subtitle = 'Facility and process details pending owner confirmation.',
       summary = 'Facility and process details pending owner confirmation.'
 WHERE slug = 'manufacturing-facility';
