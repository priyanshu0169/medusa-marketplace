import { FolderX } from "lucide-react"
import { ButtonLink } from "@/components/ui/button"
import { EmptyState } from "@/components/ui/primitives"

export default function CategoryNotFound() {
  return (
    <EmptyState icon={<FolderX />} title="Category not found" action={<ButtonLink href="/search">Browse all products</ButtonLink>}>
      This category doesn&apos;t exist or has no products in this catalog.
    </EmptyState>
  )
}
