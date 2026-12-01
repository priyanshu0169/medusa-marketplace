import { model } from "@medusajs/framework/utils"

/** Bookkeeping for the product search read model (the tables themselves are created by SQL migrations). */
export const SearchIndexState = model.define("search_index_state", {
  id: model.id({ prefix: "srch" }).primaryKey(),
  last_full_rebuild_at: model.dateTime().nullable(),
  documents: model.number().default(0),
  vocabulary_words: model.number().default(0),
})
