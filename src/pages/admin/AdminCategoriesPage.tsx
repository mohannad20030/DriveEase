import { createCategory, deleteCategory, listCategories, updateCategory } from '../../api/categoryApi'
import LookupManager from '../../components/common/LookupManager'
import PageTitle from '../../components/common/PageTitle'

export default function AdminCategoriesPage() {
  return (
    <>
      <PageTitle eyebrow="Fleet" title="Categories" lead="Group cars so customers can filter them (Economy, SUV, Luxury…)." />
      <LookupManager noun="Category" load={listCategories} create={createCategory} update={updateCategory} remove={deleteCategory} />
    </>
  )
}
