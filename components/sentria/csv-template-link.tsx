"use client"

import { Upload } from "@/lib/icons"
import { INPUT_COLUMNS, INPUT_DEPARTMENTS, columnsForUpload, emptyCsv } from "@/lib/csv-columns"
import { useTx } from "@/lib/i18n"
import { cn } from "@/lib/utils"

function TemplateButton({
  columns,
  name,
  label,
  testId,
  className,
}: {
  columns: string[]
  name: string
  label: string
  testId: string
  className?: string
}) {
  function download() {
    const blob = new Blob([emptyCsv(columns)], { type: "text/csv;charset=utf-8" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")

    link.href = url
    link.download = name
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <button
      type="button"
      onClick={download}
      data-testid={testId}
      data-columns={columns.join(",")}
      className={cn(
        "inline-flex items-center gap-1.5 text-xs font-semibold underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        className
      )}
    >
      <Upload className="h-3.5 w-3.5 rotate-180" aria-hidden="true" />
      {label}
    </button>
  )
}

/** "Download an empty CSV": the header row for a department (else its sector),
 *  so a file can be filled in before it is imported. Says nothing when no
 *  columns are known for it. A farm or a cooperative gets a second link for
 *  the farm input file. */
export function CsvTemplateLink({
  department,
  sector,
  className,
}: {
  department?: string | null
  sector?: string | null
  className?: string
}) {
  const tx = useTx()
  const columns = columnsForUpload(department, sector)
  const inputs = Boolean(department && INPUT_DEPARTMENTS.includes(department))

  if (columns.length === 0 && !inputs) return null

  return (
    <>
      {columns.length > 0 && (
        <TemplateButton
          columns={columns}
          name={`sentria-${department || sector}-template.csv`}
          label={tx("Télécharger un CSV vide", "Download an empty CSV")}
          testId="csv-template"
          className={className}
        />
      )}
      {inputs && (
        <TemplateButton
          columns={INPUT_COLUMNS}
          name={`sentria-${department}-inputs-template.csv`}
          label={tx("Télécharger un CSV vide des intrants", "Download an empty farm inputs CSV")}
          testId="csv-template-inputs"
          className={className}
        />
      )}
    </>
  )
}
