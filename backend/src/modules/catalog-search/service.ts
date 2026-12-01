import { MedusaService } from "@medusajs/framework/utils"
import { SearchIndexState } from "./models/search-index-state"

/** Owns the search read model's migrations and bookkeeping; queries run in search/engine.ts. */
class SearchModuleService extends MedusaService({ SearchIndexState }) {}

export default SearchModuleService
