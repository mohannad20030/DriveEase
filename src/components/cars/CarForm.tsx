import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { uploadCarPhoto } from '../../api/carApi'
import { errorMessage, fileUrl } from '../../api/client'
import type { Car, CarInput, Category, Feature } from '../../types/car'
import { CAR_STATUSES, FUEL_TYPES, TRANSMISSIONS } from '../../utils/constants'
import Button from '../common/Button'
import Input from '../common/Input'
import Select from '../common/Select'

interface CarFormProps {
  initial?: Car
  categories: Category[]
  features: Feature[]
  saving: boolean
  serverErrors?: Record<string, string>
  onSubmit: (input: CarInput) => void
  onCancel: () => void
}

type ImageRow = CarInput['images'][number]

// Prepares the form: empty for a new car, or filled with the values of the car.
function toForm(car?: Car) {
  return {
    categoryId: car?.categoryId ? String(car.categoryId) : '',
    brand: car?.brand ?? '',
    model: car?.model ?? '',
    year: String(car?.year ?? new Date().getFullYear()),
    licensePlate: car?.licensePlate ?? '',
    color: car?.color ?? '',
    description: car?.description ?? '',
    dailyPrice: car ? String(car.dailyPrice) : '',
    weeklyPrice: car?.weeklyPrice ? String(car.weeklyPrice) : '',
    monthlyPrice: car?.monthlyPrice ? String(car.monthlyPrice) : '',
    transmission: car?.transmission ?? 'Automatic',
    fuelType: car?.fuelType ?? 'Petrol',
    engineCapacity: car?.engineCapacity ?? '',
    horsepower: car?.horsepower ? String(car.horsepower) : '',
    fuelConsumption: car?.fuelConsumption ? String(car.fuelConsumption) : '',
    seats: String(car?.seats ?? 5),
    doors: String(car?.doors ?? 4),
    mileagePolicy: car?.mileagePolicy ?? '',
    carStatus: car?.carStatus ?? 'Active',
  }
}

// The form where the admin adds or edits a car.
export default function CarForm({ initial, categories, features, saving, serverErrors = {}, onSubmit, onCancel }: CarFormProps) {
  const [form, setForm] = useState(() => toForm(initial))
  const [featureIds, setFeatureIds] = useState<number[]>(initial?.features.map((f) => f.id) ?? [])
  const [images, setImages] = useState<ImageRow[]>(
    initial?.images.map((i) => ({ imageUrl: i.imageUrl, imageType: i.imageType ?? 'Exterior', isPrimary: i.isPrimary })) ?? [
      { imageUrl: '', imageType: 'Exterior', isPrimary: true },
    ],
  )
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [photoUploading, setPhotoUploading] = useState(false)
  const photoInput = useRef<HTMLInputElement>(null)
  const allErrors = { ...serverErrors, ...errors }

  // Saves what the admin types in one field, and removes its error.
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => {
    setForm((f) => ({ ...f, [key]: e.target.value }))
    setErrors((er) => ({ ...er, [key]: '' }))
  }

  // Uploads a photo and adds it to the list. The first one becomes the main photo.
  const addUploadedPhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const photo = event.target.files?.[0]
    event.target.value = ''
    if (!photo) return

    setPhotoUploading(true)
    setErrors((oldErrors) => ({ ...oldErrors, images: '' }))
    try {
      const imageUrl = await uploadCarPhoto(photo)
      setImages((oldImages) => {
        const filledImages = oldImages.filter((image) => image.imageUrl.trim())
        const hasMainPhoto = filledImages.some((image) => image.isPrimary)
        return [...filledImages, { imageUrl, imageType: 'Exterior', isPrimary: !hasMainPhoto }]
      })
    } catch (error) {
      setErrors((oldErrors) => ({ ...oldErrors, images: errorMessage(error) }))
    } finally {
      setPhotoUploading(false)
    }
  }

  // Changes text to a number. Empty text becomes null.
  const optionalNumber = (value: string) => (value.trim() === '' ? null : Number(value))

  // Checks the form and shows the errors. Returns true if everything is correct.
  const validate = () => {
    const next: Record<string, string> = {}
    const year = Number(form.year)
    if (!form.brand.trim()) next.brand = 'Required.'
    if (!form.model.trim()) next.model = 'Required.'
    if (!form.licensePlate.trim()) next.licensePlate = 'Required.'
    if (!form.description.trim()) next.description = 'Required.'
    if (!(year >= 1990 && year <= new Date().getFullYear() + 1)) next.year = 'Enter a valid year.'
    if (!(Number(form.dailyPrice) > 0)) next.dailyPrice = 'Must be more than 0.'
    if (form.weeklyPrice && !(Number(form.weeklyPrice) > 0)) next.weeklyPrice = 'Must be more than 0.'
    if (form.monthlyPrice && !(Number(form.monthlyPrice) > 0)) next.monthlyPrice = 'Must be more than 0.'
    if (!(Number(form.seats) >= 1)) next.seats = 'At least 1.'
    if (!(Number(form.doors) >= 1)) next.doors = 'At least 1.'
    if (!images.some((i) => i.imageUrl.trim())) next.images = 'Add at least one photo.'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  // Checks the form, then sends the car to the page that saves it.
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!validate()) return
    const cleanImages = images.filter((i) => i.imageUrl.trim())
    if (!cleanImages.some((i) => i.isPrimary)) cleanImages[0].isPrimary = true
    onSubmit({
      categoryId: form.categoryId ? Number(form.categoryId) : null,
      brand: form.brand.trim(),
      model: form.model.trim(),
      year: Number(form.year),
      licensePlate: form.licensePlate.trim(),
      color: form.color.trim() || null,
      description: form.description.trim(),
      dailyPrice: Number(form.dailyPrice),
      weeklyPrice: optionalNumber(form.weeklyPrice),
      monthlyPrice: optionalNumber(form.monthlyPrice),
      transmission: form.transmission,
      fuelType: form.fuelType,
      engineCapacity: form.engineCapacity.trim() || null,
      horsepower: optionalNumber(form.horsepower),
      fuelConsumption: optionalNumber(form.fuelConsumption),
      seats: Number(form.seats),
      doors: Number(form.doors),
      mileagePolicy: form.mileagePolicy.trim() || null,
      carStatus: form.carStatus as Car['carStatus'],
      featureIds,
      images: cleanImages,
    })
  }

  // Changes one photo. Only one photo can be the main one.
  const updateImage = (index: number, changes: Partial<ImageRow>) =>
    setImages((rows) =>
      rows.map((row, i) => {
        if (changes.isPrimary) return i === index ? { ...row, ...changes } : { ...row, isPrimary: false }
        return i === index ? { ...row, ...changes } : row
      }),
    )

  return (
    <form onSubmit={submit} noValidate>
      <section className="panel">
        <h2 className="panel-title">Basic information</h2>
        <div className="form-grid" style={{ marginTop: 20 }}>
          <Input label="Brand" required value={form.brand} onChange={set('brand')} error={allErrors.brand} />
          <Input label="Model" required value={form.model} onChange={set('model')} error={allErrors.model} />
          <Input label="Year" required type="number" value={form.year} onChange={set('year')} error={allErrors.year} />
          <Input label="License plate" required value={form.licensePlate} onChange={set('licensePlate')} error={allErrors.licensePlate} />
          <Select
            label="Category"
            placeholder="No category"
            value={form.categoryId}
            onChange={set('categoryId')}
            options={categories.map((c) => ({ value: c.id, label: c.name }))}
          />
          <Input label="Color" value={form.color} onChange={set('color')} />
          <Select label="Status" value={form.carStatus} onChange={set('carStatus')} options={CAR_STATUSES} />
          <Input label="Mileage policy" value={form.mileagePolicy} onChange={set('mileagePolicy')} placeholder="e.g. Unlimited mileage" />
          <Input
            className="span-2"
            label="Description"
            required
            multiline
            value={form.description}
            onChange={set('description')}
            error={allErrors.description}
          />
        </div>
      </section>

      <section className="panel">
        <h2 className="panel-title">Pricing</h2>
        <p className="panel-subtitle" style={{ marginTop: 10 }}>
          Weekly and monthly prices are optional. When set, long rentals use them automatically.
        </p>
        <div className="form-grid">
          <Input label="Daily price ($)" required type="number" min={0} step="0.01" value={form.dailyPrice} onChange={set('dailyPrice')} error={allErrors.dailyPrice} />
          <Input label="Weekly price ($)" type="number" min={0} step="0.01" value={form.weeklyPrice} onChange={set('weeklyPrice')} error={allErrors.weeklyPrice} />
          <Input label="Monthly price ($)" type="number" min={0} step="0.01" value={form.monthlyPrice} onChange={set('monthlyPrice')} error={allErrors.monthlyPrice} />
        </div>
      </section>

      <section className="panel">
        <h2 className="panel-title">Specifications</h2>
        <div className="form-grid" style={{ marginTop: 20 }}>
          <Select label="Transmission" value={form.transmission} onChange={set('transmission')} options={TRANSMISSIONS} />
          <Select label="Fuel type" value={form.fuelType} onChange={set('fuelType')} options={FUEL_TYPES} />
          <Input label="Engine capacity" value={form.engineCapacity} onChange={set('engineCapacity')} placeholder="e.g. 2.0L" />
          <Input label="Horsepower" type="number" min={0} value={form.horsepower} onChange={set('horsepower')} />
          <Input label="Fuel consumption (L/100km)" type="number" min={0} step="0.1" value={form.fuelConsumption} onChange={set('fuelConsumption')} />
          <Input label="Seats" required type="number" min={1} value={form.seats} onChange={set('seats')} error={allErrors.seats} />
          <Input label="Doors" required type="number" min={1} value={form.doors} onChange={set('doors')} error={allErrors.doors} />
        </div>
        <p className="field-label" style={{ margin: '24px 0 10px' }}>
          Features
        </p>
        <div className="driver-list">
          {features.map((f) => {
            const selected = featureIds.includes(f.id)
            return (
              <label key={f.id} className={`driver-option ${selected ? 'selected' : ''}`}>
                <input
                  type="checkbox"
                  checked={selected}
                  onChange={() => setFeatureIds((ids) => (selected ? ids.filter((id) => id !== f.id) : [...ids, f.id]))}
                />
                {f.name}
              </label>
            )
          })}
        </div>
      </section>

      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title">Photos</h2>
          <div className="table-actions">
            <input
              ref={photoInput}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              aria-label="Choose a car photo"
              onChange={addUploadedPhoto}
            />
            <Button size="sm" loading={photoUploading} onClick={() => photoInput.current?.click()}>
              Upload photo
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setImages((rows) => [...rows, { imageUrl: '', imageType: 'Interior', isPrimary: false }])}>
              Add link
            </Button>
          </div>
        </div>
        {allErrors.images && <p className="field-error">{allErrors.images}</p>}
        <div className="stack">
          {images.map((img, index) => (
            <div key={index} className="row" style={{ alignItems: 'flex-end' }}>
              {img.imageUrl && <img className="thumb" src={fileUrl(img.imageUrl) ?? ''} alt="" style={{ width: 90, height: 60, objectFit: 'cover' }} />}
              {img.imageUrl.startsWith('/api/cars/photos/') ? (
                <p className="muted grow" style={{ paddingBottom: 14 }}>Photo {index + 1} · uploaded</p>
              ) : (
                <Input
                  label={`Photo ${index + 1} URL`}
                  value={img.imageUrl}
                  onChange={(e) => updateImage(index, { imageUrl: e.target.value })}
                  placeholder="https://…"
                  className="grow"
                />
              )}
              <Select
                label="Type"
                value={img.imageType}
                options={['Exterior', 'Interior']}
                onChange={(e) => updateImage(index, { imageType: e.target.value as ImageRow['imageType'] })}
              />
              <label className="checkbox-row" style={{ paddingBottom: 14 }}>
                <input type="radio" name="primary" checked={img.isPrimary} onChange={() => updateImage(index, { isPrimary: true })} />
                Main photo
              </label>
              <button
                type="button"
                className="icon-btn danger"
                style={{ marginBottom: 6 }}
                onClick={() => setImages((rows) => rows.filter((_, i) => i !== index))}
                aria-label={`Remove photo ${index + 1}`}
                disabled={images.length === 1}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      </section>

      <div className="form-actions">
        <Button type="submit" loading={saving}>
          {initial ? 'Save changes' : 'Add car'}
        </Button>
        <Button variant="secondary" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
