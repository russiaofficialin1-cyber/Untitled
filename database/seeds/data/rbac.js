'use strict';
/**
 * RBAC definitions for KRYOFALCON admin panel.
 * permission keys are "<module>.<action>"; super admin role carries '*'.
 */

const MODULES = {
  dashboard: ['view'],
  products: ['view', 'create', 'edit', 'delete'],
  templates: ['view', 'create', 'edit', 'delete'],
  designs: ['view', 'edit', 'approve'],
  customers: ['view', 'edit'],
  enquiries: ['view', 'edit'],
  quotations: ['view', 'create', 'edit', 'delete'],
  orders: ['view', 'edit', 'cancel'],
  payments: ['view', 'verify'],
  delivery: ['view', 'edit'],
  production: ['view', 'edit'],
  inventory: ['view', 'edit'],
  quality: ['view', 'edit'],
  dealers: ['view', 'edit'],
  cms: ['view', 'create', 'edit', 'delete'],
  knowledge: ['view', 'create', 'edit', 'delete'],
  media: ['view', 'create', 'edit', 'delete'],
  settings: ['view', 'edit'],
  users: ['view', 'create', 'edit'],
  logs: ['view'],
  backups: ['view', 'run'],
  crm: ['view', 'edit'],
};

function permissionList() {
  const list = [];
  for (const [module, actions] of Object.entries(MODULES)) {
    for (const action of actions) {
      list.push({ key: `${module}.${action}`, module, description: `${action} ${module}` });
    }
  }
  return list;
}

const ROLES = [
  {
    slug: 'super_admin',
    name: 'Super Administrator',
    description: 'Full access to every module including settings, users and backups.',
    permissions: ['*'],
  },
  {
    slug: 'content_manager',
    name: 'Content Manager',
    description: 'Website CMS, products, templates, media and FAQs.',
    permissions: [
      'dashboard.view', 'products.view', 'products.create', 'products.edit',
      'templates.view', 'templates.create', 'templates.edit',
      'cms.view', 'cms.create', 'cms.edit', 'media.view', 'media.create', 'media.edit',
      'knowledge.view', 'knowledge.create', 'knowledge.edit', 'knowledge.delete',
      'designs.view', 'logs.view',
    ],
  },
  {
    slug: 'sales_executive',
    name: 'Sales Executive',
    description: 'Enquiries, quotations, orders, customers and CRM follow-ups.',
    permissions: [
      'dashboard.view', 'customers.view', 'customers.edit',
      'enquiries.view', 'enquiries.edit',
      'quotations.view', 'quotations.create', 'quotations.edit',
      'orders.view', 'orders.edit',
      'designs.view', 'designs.edit',
      'crm.view', 'crm.edit',
      'delivery.view', 'dealers.view', 'dealers.edit', 'logs.view',
    ],
  },
  {
    slug: 'production_manager',
    name: 'Production Manager',
    description: 'Production orders, inventory, batches and quality records.',
    permissions: [
      'dashboard.view', 'production.view', 'production.edit',
      'inventory.view', 'inventory.edit', 'quality.view', 'quality.edit',
      'orders.view', 'delivery.view', 'logs.view',
    ],
  },
  {
    slug: 'support_agent',
    name: 'Support Agent',
    description: 'Customer support requests, complaints and read-only order views.',
    permissions: [
      'dashboard.view', 'customers.view', 'enquiries.view', 'enquiries.edit',
      'orders.view', 'quality.view', 'crm.view', 'crm.edit', 'logs.view',
    ],
  },
];

module.exports = { MODULES, permissionList, ROLES };
