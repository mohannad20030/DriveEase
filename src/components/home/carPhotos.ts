export const PHOTO_COUNT = 84

// Makes the address of a photo, for example /car-photos/large/007.webp. Phones get smaller photos.
export function photoUrl(index: number): string {
  const size = window.innerWidth <= 700 ? 'small' : 'large'
  return `/car-photos/${size}/${String(index).padStart(3, '0')}.webp`
}

// Downloads one photo.
async function loadPhoto(index: number): Promise<HTMLImageElement> {
  const photo = new Image()
  photo.src = photoUrl(index)
  await photo.decode()
  return photo
}

// Chooses the order of the downloads: first every 8th photo, so the animation can start early, then the rest.
function getDownloadOrder(): number[] {
  const all = Array.from({ length: PHOTO_COUNT }, (_, index) => index)
  const first = all.filter((index) => index % 8 === 0)
  const rest = all.filter((index) => index % 8 !== 0)
  return [...first, ...rest]
}

// Downloads the photos and keeps them. onLoad runs after every photo.
export async function loadCarPhotos(photos: HTMLImageElement[], onLoad: () => void): Promise<void> {
  photos[0] = await loadPhoto(0)
  onLoad()

  for (const index of getDownloadOrder()) {
    loadPhoto(index)
      .then((photo) => {
        photos[index] = photo
        onLoad()
      })
      .catch(() => undefined)
  }
}

// Finds the photo with this number, or the closest one before it that is already downloaded.
export function findClosestPhoto(photos: HTMLImageElement[], index: number): HTMLImageElement | undefined {
  for (let number = index; number >= 0; number--) {
    if (photos[number]) return photos[number]
  }
  return undefined
}
