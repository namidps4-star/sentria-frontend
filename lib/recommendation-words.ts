import { localized, type Localized } from "@/lib/i18n"

/* The words a recommendation is shown with: its kind, and what acting on it avoids. */

export const CATEGORY_LABEL: Record<string, Localized> = {
  maintenance: localized("Maintenance", "Maintenance"),
  fuel: localized("Carburant", "Fuel"),
  delay: localized("Retard", "Delay"),
  stock: localized("Stock", "Stock"),
  cold_chain: localized("Chaîne du froid", "Cold chain"),
  expiry: localized("Expiration", "Expiry"),
  capacity: localized("Capacité", "Capacity"),
  predictive: localized("Prédictif", "Predictive"),
  storage: localized("Stockage", "Storage"),
  sales: localized("Ventes", "Sales"),
  staffing: localized("Personnel", "Staffing"),
  shrinkage: localized("Démarque", "Shrinkage"),
  deadstock: localized("Stock dormant", "Dead stock"),
  credit: localized("Crédit client", "Customer credit"),
  operations: localized("Opérations", "Operations"),
  diagnostics: localized("Diagnostic", "Diagnostics"),
  critical_supply: localized("Stock critique", "Critical stock"),
  distribution: localized("Répartition", "Distribution"),
  other: localized("Autre", "Other"),
}

export const IMPACT_HINT: Record<string, Localized> = {
  maintenance: localized(
    "Évite un arrêt non planifié de plusieurs heures",
    "Avoids an unplanned stoppage of several hours"
  ),
  fuel: localized(
    "Évite une immobilisation faute de carburant",
    "Avoids a vehicle standing still for want of fuel"
  ),
  delay: localized(
    "Limite un retard qui peut s'aggraver rapidement",
    "Contains a delay that can get worse quickly"
  ),
  stock: localized(
    "Évite une rupture de stock imminente",
    "Avoids a stockout that is about to happen"
  ),
  cold_chain: localized(
    "Évite une perte de produits par rupture du froid",
    "Avoids losing product to a break in the cold chain"
  ),
  expiry: localized(
    "Évite une perte liée à des produits périmés",
    "Avoids a loss to expired product"
  ),
  capacity: localized(
    "Évite une saturation qui bloque le flux",
    "Avoids a bottleneck that stops the flow"
  ),
  predictive: localized(
    "Anticipe une panne avant qu'elle ne survienne",
    "Gets ahead of a breakdown before it happens"
  ),
  storage: localized(
    "Évite une perte liée à une durée de stockage trop longue",
    "Avoids a loss to goods sitting in storage too long"
  ),
  sales: localized(
    "Limite une perte de chiffre d'affaires qui s'installe",
    "Contains a revenue loss that is setting in"
  ),
  staffing: localized(
    "Évite des files d'attente et des ventes perdues",
    "Avoids queues and lost sales"
  ),
  shrinkage: localized(
    "Limite une perte de marchandise non expliquée",
    "Contains unexplained loss of goods"
  ),
  deadstock: localized(
    "Libère la trésorerie bloquée dans des invendus",
    "Frees up cash tied up in unsold stock"
  ),
  credit: localized(
    "Évite une créance qui ne sera jamais payée",
    "Avoids a debt that will never be paid"
  ),
  operations: localized(
    "Débloque une opération qui empêche de vendre",
    "Unblocks an operation that is stopping you selling"
  ),
  other: localized(
    "Évite une perturbation opérationnelle",
    "Avoids an operational disruption"
  ),
}
