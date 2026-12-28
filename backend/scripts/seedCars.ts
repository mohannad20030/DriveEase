/**
 * Seeds categories, features, cars, car images and car features.
 *
 * Safe to run more than once: rows are matched by their unique name or
 * license plate and updated instead of duplicated, and nothing is deleted.
 *
 * Run with: npm run seed:cars
 */
import type { PoolClient } from 'pg'
import { pool } from '../src/db/database.js'

type CarStatus = 'Active' | 'Inactive' | 'Under Maintenance' | 'Retired'

interface SeedCar {
  brand: string
  model: string
  year: number
  category: string
  licensePlate: string
  color: string
  dailyPrice: number
  transmission: 'Automatic' | 'Manual'
  fuelType: 'Petrol' | 'Diesel' | 'Hybrid' | 'Electric'
  engineCapacity: string
  horsepower: number
  seats: number
  doors: number
  image: string
  features: 'all' | 'basic'
  carStatus?: CarStatus
}

const APEX = 'https://apexmotors-pro.vercel.app/assets/'
// Makes the link of a photo from Unsplash.
const UNSPLASH = (photo: string) => `https://images.unsplash.com/${photo}?auto=format&fit=crop&w=1200&q=80`

const CATEGORIES = [
  { name: 'Economy', description: 'Small, fuel-efficient cars for the city' },
  { name: 'Sports', description: 'Fast, agile cars for drivers who love the road' },
  { name: 'Supercar', description: 'Exotic performance cars' },
  { name: 'Luxury', description: 'Premium comfort for business and events' },
  { name: 'SUV', description: 'Spacious cars for families and trips' },
  { name: 'Electric', description: 'Zero-emission electric cars' },
]

const ALL_FEATURES = ['GPS', 'Bluetooth', 'Parking Sensors', 'Air Conditioning', 'Leather Seats', 'Airbags', 'ABS']
const BASIC_FEATURES = ['Bluetooth', 'Air Conditioning', 'Airbags', 'ABS']

const CARS: SeedCar[] = [
  // The three cars that were added to the database by hand earlier.
  { brand: 'Porsche', model: 'Panamera Turbo', year: 2018, category: 'Luxury', licensePlate: 'B-123456', color: 'Black', dailyPrice: 30, transmission: 'Automatic', fuelType: 'Petrol', engineCapacity: '4.0L', horsepower: 550, seats: 4, doors: 5, image: UNSPLASH('photo-1503376780353-7e6692767b70'), features: 'basic' },
  { brand: 'Honda', model: 'CR-V', year: 2016, category: 'SUV', licensePlate: 'B-234567', color: 'White', dailyPrice: 70, transmission: 'Automatic', fuelType: 'Petrol', engineCapacity: '2.0L', horsepower: 155, seats: 5, doors: 5, image: UNSPLASH('photo-1519641471654-76ce0107ad1b'), features: 'all' },
  { brand: 'Ferrari', model: '458 Speciale', year: 2015, category: 'Supercar', licensePlate: 'B-345678', color: 'Yellow', dailyPrice: 120, transmission: 'Automatic', fuelType: 'Petrol', engineCapacity: '4.5L', horsepower: 597, seats: 2, doors: 2, image: UNSPLASH('photo-1503736334956-4c8f8e92946d'), features: 'all' },
  // The fleet shown on the website's demo data.
  { brand: 'Toyota', model: 'Camry', year: 2022, category: 'Economy', licensePlate: 'B-483689', color: 'White', dailyPrice: 45, transmission: 'Automatic', fuelType: 'Petrol', engineCapacity: '2.5L', horsepower: 203, seats: 5, doors: 4, image: APEX + '2020-toyta-camry-avif-IprBBGsW.avif', features: 'basic' },
  { brand: 'BMW', model: '3 Series', year: 2024, category: 'Luxury', licensePlate: 'B-485068', color: 'Grey', dailyPrice: 95, transmission: 'Automatic', fuelType: 'Petrol', engineCapacity: '2.0L', horsepower: 255, seats: 5, doors: 4, image: APEX + '2026-BMW-3-Series--B6PHMfcD.avif', features: 'all' },
  { brand: 'Mercedes-Benz', model: 'C-Class', year: 2023, category: 'Luxury', licensePlate: 'B-486447', color: 'Red', dailyPrice: 110, transmission: 'Automatic', fuelType: 'Hybrid', engineCapacity: '2.0L', horsepower: 255, seats: 5, doors: 4, image: APEX + 'Mercedes%20C%20Class%20EV%20red-CeRqUq_g.jpg', features: 'all' },
  { brand: 'Range Rover', model: 'SV', year: 2025, category: 'SUV', licensePlate: 'B-487826', color: 'Bronze', dailyPrice: 130, transmission: 'Automatic', fuelType: 'Petrol', engineCapacity: '4.4L', horsepower: 606, seats: 5, doors: 5, image: APEX + 'RangRover-manual-silver-BqPfoZ3T.png', features: 'all' },
  { brand: 'Porsche', model: '911 GT3 RS', year: 2025, category: 'Sports', licensePlate: 'B-489205', color: 'Pink', dailyPrice: 650, transmission: 'Automatic', fuelType: 'Petrol', engineCapacity: '4.0L', horsepower: 518, seats: 2, doors: 2, image: APEX + 'porsche911gt3rs-pink-DgeSHB57.jpg', features: 'all' },
  { brand: 'McLaren', model: '720S', year: 2022, category: 'Supercar', licensePlate: 'B-490584', color: 'Blue', dailyPrice: 900, transmission: 'Automatic', fuelType: 'Petrol', engineCapacity: '4.0L', horsepower: 710, seats: 2, doors: 2, image: APEX + 'McLaren-720s-blue-Dhwd-Ftk.jpg', features: 'all' },
  { brand: 'Jeep', model: 'Gladiator', year: 2024, category: 'SUV', licensePlate: 'B-491963', color: 'Grey', dailyPrice: 120, transmission: 'Manual', fuelType: 'Petrol', engineCapacity: '3.6L', horsepower: 285, seats: 5, doors: 4, image: APEX + 'jeepgladiator-nardogray-DSC2bQPc.jpg', features: 'basic' },
  { brand: 'BMW', model: 'M4 Competition', year: 2023, category: 'Sports', licensePlate: 'B-493342', color: 'Black', dailyPrice: 380, transmission: 'Automatic', fuelType: 'Petrol', engineCapacity: '3.0L', horsepower: 503, seats: 4, doors: 2, image: APEX + 'BMWM4G82black-D7pI0xEy.jpg', features: 'all' },
  { brand: 'Lamborghini', model: 'Huracan EVO', year: 2022, category: 'Supercar', licensePlate: 'B-494721', color: 'Black', dailyPrice: 1100, transmission: 'Automatic', fuelType: 'Petrol', engineCapacity: '5.2L', horsepower: 631, seats: 2, doors: 2, image: APEX + 'lamborghiniImage-DdEcKWIc.jpg', features: 'all', carStatus: 'Under Maintenance' },
  { brand: 'Tesla', model: 'Model S Plaid', year: 2024, category: 'Electric', licensePlate: 'B-496100', color: 'Dark blue', dailyPrice: 220, transmission: 'Automatic', fuelType: 'Electric', engineCapacity: 'Electric', horsepower: 1020, seats: 5, doors: 4, image: APEX + 'tesla-model-s-plaid-darkblue-DQsGLJ8L.jpg', features: 'all' },
  { brand: 'Porsche', model: 'Taycan Turbo S', year: 2025, category: 'Electric', licensePlate: 'B-497479', color: 'Grey', dailyPrice: 480, transmission: 'Automatic', fuelType: 'Electric', engineCapacity: 'Electric', horsepower: 750, seats: 4, doors: 4, image: APEX + 'porsche-taycan-turbo-s-grey-Do0PxDW1.jpg', features: 'all' },
  { brand: 'Toyota', model: 'Land Cruiser GR Sport', year: 2025, category: 'SUV', licensePlate: 'B-498858', color: 'Black', dailyPrice: 190, transmission: 'Automatic', fuelType: 'Diesel', engineCapacity: '3.3L', horsepower: 305, seats: 7, doors: 5, image: APEX + 'toyota-land-cruiser-gr-sport-black-iDHugwbd.jpg', features: 'all' },
  { brand: 'Mercedes-Benz', model: 'S 580 e', year: 2022, category: 'Luxury', licensePlate: 'B-500237', color: 'Silver', dailyPrice: 260, transmission: 'Automatic', fuelType: 'Hybrid', engineCapacity: '3.0L', horsepower: 503, seats: 5, doors: 4, image: APEX + 'mercedes-s580e-silver-wbGcZLt1.jpg', features: 'all' },
  { brand: 'Porsche', model: 'Panamera Turbo', year: 2018, category: 'Luxury', licensePlate: 'B-501616', color: 'Black', dailyPrice: 50, transmission: 'Automatic', fuelType: 'Petrol', engineCapacity: '4.0L', horsepower: 550, seats: 4, doors: 5, image: UNSPLASH('photo-1503376780353-7e6692767b70'), features: 'basic' },
]

// Checks if this is a fast car.
const isPerformance = (category: string) => category === 'Sports' || category === 'Supercar'

// Saves the categories and returns their ids.
async function seedCategories(client: PoolClient): Promise<Map<string, number>> {
  const ids = new Map<string, number>()
  for (const category of CATEGORIES) {
    const { rows } = await client.query<{ id: number }>(
      `INSERT INTO categories (name, description)
       VALUES ($1, $2)
       ON CONFLICT (name) DO UPDATE SET description = EXCLUDED.description
       RETURNING id`,
      [category.name, category.description],
    )
    ids.set(category.name, rows[0].id)
  }
  return ids
}

// Saves the features and returns their ids.
async function seedFeatures(client: PoolClient): Promise<Map<string, number>> {
  const ids = new Map<string, number>()
  for (const name of ALL_FEATURES) {
    // DO UPDATE (to the same value) so RETURNING also gives the id of an existing row.
    const { rows } = await client.query<{ id: number }>(
      `INSERT INTO features (name)
       VALUES ($1)
       ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
       RETURNING id`,
      [name],
    )
    ids.set(name, rows[0].id)
  }
  return ids
}

// Saves one car with its photo and features. If the license plate exists, the car is updated.
async function seedCar(client: PoolClient, car: SeedCar, categoryIds: Map<string, number>, featureIds: Map<string, number>): Promise<void> {
  const categoryId = categoryIds.get(car.category)
  if (!categoryId) throw new Error(`Unknown category "${car.category}" for ${car.brand} ${car.model}.`)

  const description = `The ${car.brand} ${car.model} combines ${
    isPerformance(car.category) ? 'track-ready performance' : 'everyday comfort'
  } with modern safety features. Cleaned, inspected and fully insured before every rental.`
  const fuelConsumption = car.fuelType === 'Electric' ? null : Math.round((6 + car.horsepower / 120) * 10) / 10
  const mileagePolicy = car.dailyPrice > 300 ? '150 km/day, $2 per extra km' : 'Unlimited mileage'

  const { rows } = await client.query<{ id: number }>(
    `INSERT INTO cars (
       category_id, brand, model, year, license_plate, color, description,
       daily_price, weekly_price, monthly_price, transmission, fuel_type,
       engine_capacity, horsepower, fuel_consumption, seats, doors, mileage_policy, car_status
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
     ON CONFLICT (license_plate) DO UPDATE SET
       category_id = EXCLUDED.category_id,
       brand = EXCLUDED.brand,
       model = EXCLUDED.model,
       year = EXCLUDED.year,
       color = EXCLUDED.color,
       description = EXCLUDED.description,
       transmission = EXCLUDED.transmission,
       fuel_type = EXCLUDED.fuel_type,
       engine_capacity = EXCLUDED.engine_capacity,
       horsepower = EXCLUDED.horsepower,
       fuel_consumption = EXCLUDED.fuel_consumption,
       seats = EXCLUDED.seats,
       doors = EXCLUDED.doors,
       mileage_policy = EXCLUDED.mileage_policy
     RETURNING id`,
    [
      categoryId,
      car.brand,
      car.model,
      car.year,
      car.licensePlate,
      car.color,
      description,
      car.dailyPrice,
      Math.round(car.dailyPrice * 6),
      Math.round(car.dailyPrice * 22),
      car.transmission,
      car.fuelType,
      car.engineCapacity,
      car.horsepower,
      fuelConsumption,
      car.seats,
      car.doors,
      mileagePolicy,
      car.carStatus ?? 'Active',
    ],
  )
  const carId = rows[0].id

  // Add the image only if this car doesn't have it yet. It becomes the main
  // image only when the car has no main image, so an admin's choice is kept.
  await client.query(
    `INSERT INTO car_images (car_id, image_url, image_type, is_primary)
     SELECT $1, $2, 'Exterior',
            NOT EXISTS (SELECT 1 FROM car_images WHERE car_id = $1 AND is_primary)
     WHERE NOT EXISTS (SELECT 1 FROM car_images WHERE car_id = $1 AND image_url = $2)`,
    [carId, car.image],
  )

  for (const name of car.features === 'all' ? ALL_FEATURES : BASIC_FEATURES) {
    await client.query(
      `INSERT INTO car_features (car_id, feature_id)
       VALUES ($1, $2)
       ON CONFLICT (car_id, feature_id) DO NOTHING`,
      [carId, featureIds.get(name)],
    )
  }
}

// Saves all the categories, features and cars in one transaction, then writes a summary in the terminal.
async function main(): Promise<void> {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const categoryIds = await seedCategories(client)
    const featureIds = await seedFeatures(client)
    for (const car of CARS) await seedCar(client, car, categoryIds, featureIds)
    await client.query('COMMIT')

    const { rows } = await client.query<{ cars: string; active: string; images: string; withoutMainImage: string }>(
      `SELECT
         (SELECT COUNT(*) FROM cars) AS cars,
         (SELECT COUNT(*) FROM cars WHERE car_status = 'Active') AS active,
         (SELECT COUNT(*) FROM car_images) AS images,
         (SELECT COUNT(*) FROM cars
           WHERE NOT EXISTS (
             SELECT 1 FROM car_images
             WHERE car_images.car_id = cars.id AND car_images.is_primary
           )) AS "withoutMainImage"`,
    )
    const summary = rows[0]
    console.log(
      `Seeded ${CATEGORIES.length} categories, ${ALL_FEATURES.length} features and ${CARS.length} cars. ` +
        `The database now has ${summary.cars} cars (${summary.active} active) and ${summary.images} images; ` +
        `${summary.withoutMainImage} cars have no main image.`,
    )
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
    await pool.end()
  }
}

main().catch((error: unknown) => {
  console.error('Seeding cars failed:', error)
  process.exitCode = 1
})
