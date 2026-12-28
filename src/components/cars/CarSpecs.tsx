import type { Car } from '../../types/car'

// Shows the details of a car, like the year, seats and engine.
export default function CarSpecs({ car }: { car: Car }) {
  const specs: [string, string | number | null][] = [
    ['Year', car.year],
    ['Category', car.categoryName],
    ['Transmission', car.transmission],
    ['Fuel type', car.fuelType],
    ['Engine', car.engineCapacity],
    ['Horsepower', car.horsepower ? `${car.horsepower} hp` : null],
    ['Consumption', car.fuelConsumption ? `${car.fuelConsumption} L/100km` : null],
    ['Seats', car.seats],
    ['Doors', car.doors],
    ['Color', car.color],
    ['Mileage', car.mileagePolicy],
    ['Plate', car.licensePlate],
  ]

  return (
    <>
      <h2 className="specifications-title">Specifications</h2>
      <div className="specifications-grid">
        {specs
          .filter(([, value]) => value !== null && value !== '')
          .map(([label, value]) => (
            <div key={label} className="specification-item">
              <span>{label}</span>
              <strong>{value}</strong>
            </div>
          ))}
      </div>
      {car.features.length > 0 && (
        <>
          <h2 className="specifications-title">Features</h2>
          <div className="feature-chips">
            {car.features.map((f) => (
              <span key={f.id} className="feature-chip">
                {f.name}
              </span>
            ))}
          </div>
        </>
      )}
    </>
  )
}
