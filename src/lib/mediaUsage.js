'use strict';
/**
 * Where an uploaded file is used on the website.
 * Used by the Image Library to block unsafe deletion and to re-point
 * references when an image is replaced.
 */
const db = require('../db');

const REFERENCES = [
  { table: 'banners', columns: ['image_desktop', 'image_mobile'], label: 'Homepage banner' },
  { table: 'posters', columns: ['image_path'], label: 'Poster' },
  { table: 'gallery_images', columns: ['image_path'], label: 'Gallery image' },
  { table: 'product_images', columns: ['file_path'], label: 'Product photo' },
  { table: 'founders', columns: ['photo_path'], label: 'Founder photo' },
  { table: 'site_videos', columns: ['poster_path'], label: 'Film poster' },
  { table: 'user_profiles', columns: ['avatar_path'], label: 'Customer photo' },
];

/** Return [{ table, column, label, count }] for a stored relative path. */
async function findUsage(relPath) {
  const path = String(relPath || '').replace(/^\/+/, '');
  if (!path) return [];
  const found = [];
  for (const ref of REFERENCES) {
    for (const column of ref.columns) {
      const row = await db.one(`SELECT COUNT(*) AS c FROM ${ref.table} WHERE ${column} = ?`, [path]);
      if (row && row.c > 0) found.push({ table: ref.table, column, label: ref.label, count: row.c });
    }
  }
  return found;
}

/** Point every existing reference from oldPath to newPath. Returns total rows updated. */
async function replaceReferences(oldPath, newPath) {
  const from = String(oldPath || '').replace(/^\/+/, '');
  const to = String(newPath || '').replace(/^\/+/, '');
  if (!from || !to || from === to) return 0;
  let updated = 0;
  for (const ref of REFERENCES) {
    for (const column of ref.columns) {
      const [result] = await db.query(`UPDATE ${ref.table} SET ${column} = ? WHERE ${column} = ?`, [to, from]);
      updated += result.affectedRows || 0;
    }
  }
  return updated;
}

module.exports = { findUsage, replaceReferences, REFERENCES };
