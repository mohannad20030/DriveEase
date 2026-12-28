import { listActiveCars, type Car } from '../cars/carService.js'
import { writeInstructions } from './assistantInstructions.js'
import type { ChatMessage } from './assistantValidation.js'
import { askOpenRouter } from './openRouter.js'

const MOST_CARS = 50
const CAR_LINK = /\[([^\]]+)\]\([^)]*?\/cars\/(\d+)\/?\)/g
const CAR_ID = / ?\((?:car )?id:? ?#?\d+\)/gi

// Gets the active cars, sends them with our rules and the chat to the AI, then cleans the answer.
export async function answerCustomer(messages: ChatMessage[]): Promise<string> {
  const { data: cars } = await listActiveCars({ page: 1, limit: MOST_CARS, sort: 'price-asc' })

  const answer = await askOpenRouter([{ role: 'system', content: writeInstructions(cars) }, ...messages])
  return keepOnlyRealCarLinks(answer, cars).replace(CAR_ID, '')
}

// Removes links to cars that do not exist, and keeps only the name of the car.
function keepOnlyRealCarLinks(answer: string, cars: Car[]): string {
  const realCarIds = cars.map((car) => car.id)

  return answer.replace(CAR_LINK, (_link, carName: string, carId: string) => {
    const carExists = realCarIds.includes(Number(carId))
    return carExists ? `[${carName}](/cars/${carId})` : carName
  })
}
