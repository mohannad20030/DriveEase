import { useState } from 'react'
import { fileUrl } from '../../api/client'
import type { Car } from '../../types/car'
import { FALLBACK_CAR_IMAGE } from '../../utils/constants'

// Shows the photos of a car, the main one first.
export default function CarGallery({ car }: { car: Car }) {
  const images = car.images.length ? [...car.images].sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary)) : []
  const [index, setIndex] = useState(0)
  const current = fileUrl(images[index]?.imageUrl ?? null) ?? FALLBACK_CAR_IMAGE

  return (
    <div>
      <div className="gallery-main">
        <span className="gallery-tag">{car.carStatus === 'Active' ? car.categoryName ?? 'Available' : car.carStatus}</span>
        <img src={current} alt={`${car.brand} ${car.model}`} onError={(e) => (e.currentTarget.src = FALLBACK_CAR_IMAGE)} />
      </div>
      {images.length > 1 && (
        <div className="gallery-thumbs">
          {images.map((img, i) => (
            <button
              type="button"
              key={img.id}
              className={i === index ? 'active' : ''}
              onClick={() => setIndex(i)}
              aria-label={`Show ${img.imageType ?? ''} photo ${i + 1}`}
            >
              <img src={fileUrl(img.imageUrl) ?? ''} alt="" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
