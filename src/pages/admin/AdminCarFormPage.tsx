import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { createCar, getCar, updateCar } from '../../api/carApi'
import { listCategories } from '../../api/categoryApi'
import { ApiError, errorMessage } from '../../api/client'
import { listFeatures } from '../../api/featureApi'
import CarForm from '../../components/cars/CarForm'
import ErrorMessage from '../../components/common/ErrorMessage'
import Loader from '../../components/common/Loader'
import PageTitle from '../../components/common/PageTitle'
import { useFetch } from '../../hooks/useFetch'
import { useToast } from '../../hooks/useToast'
import type { CarInput } from '../../types/car'

// The page where the admin adds or edits a car.
export default function AdminCarFormPage() {
  const params = useParams()
  const id = params.id ? Number(params.id) : null
  const navigate = useNavigate()
  const toast = useToast()
  const car = useFetch(() => (id ? getCar(id) : Promise.resolve(null)), [id])
  const categories = useFetch(listCategories)
  const features = useFetch(listFeatures)
  const [saving, setSaving] = useState(false)
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({})

  if (car.loading || categories.loading || features.loading) return <Loader />
  if (car.error) return <ErrorMessage message={car.error} onRetry={car.reload} />

  // Saves the car, then goes back to the list of cars.
  const submit = async (input: CarInput) => {
    setSaving(true)
    setServerErrors({})
    try {
      if (id) await updateCar(id, input)
      else await createCar(input)
      toast.show(id ? 'Car updated.' : 'Car added to the fleet.')
      navigate('/admin/cars')
    } catch (err) {
      if (err instanceof ApiError && err.details) setServerErrors(err.details)
      toast.show(errorMessage(err), 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <PageTitle eyebrow="Fleet" title={id ? `Edit ${car.data?.brand ?? ''} ${car.data?.model ?? ''}` : 'Add a car'} />
      <CarForm
        initial={car.data ?? undefined}
        categories={categories.data ?? []}
        features={features.data ?? []}
        saving={saving}
        serverErrors={serverErrors}
        onSubmit={submit}
        onCancel={() => navigate('/admin/cars')}
      />
    </>
  )
}
