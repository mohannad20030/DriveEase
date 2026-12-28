const AVATAR_SIZE = 400
const LONGEST_DOCUMENT_SIDE = 1800
const LONGEST_CAR_PHOTO_SIDE = 1600
const JPEG_QUALITY = 0.85

interface PhotoArea {
  left: number
  top: number
  width: number
  height: number
}

// Draws the photo again in a smaller size, as a JPG.
async function drawAsJpeg(image: ImageBitmap, area: PhotoArea, width: number, height: number): Promise<File> {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height

  const drawing = canvas.getContext('2d')
  if (!drawing) throw new Error('This browser cannot prepare the photo.')

  drawing.fillStyle = 'white'
  drawing.fillRect(0, 0, width, height)
  drawing.drawImage(image, area.left, area.top, area.width, area.height, 0, 0, width, height)

  const jpeg = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY)
  })
  if (!jpeg) throw new Error('This photo could not be prepared. Try another one.')

  return new File([jpeg], 'photo.jpg', { type: 'image/jpeg' })
}

// Cuts a square from the middle of a photo, for the profile.
export async function shrinkPhoto(photo: File): Promise<File> {
  const image = await createImageBitmap(photo)
  const shortestSide = Math.min(image.width, image.height)

  const squareInTheMiddle = {
    left: (image.width - shortestSide) / 2,
    top: (image.height - shortestSide) / 2,
    width: shortestSide,
    height: shortestSide,
  }
  return drawAsJpeg(image, squareInTheMiddle, AVATAR_SIZE, AVATAR_SIZE)
}

// Makes a photo smaller without cutting it.
async function shrinkWholePhoto(photo: File, longestSideAllowed: number): Promise<File> {
  const image = await createImageBitmap(photo)
  const longestSide = Math.max(image.width, image.height)
  const scale = Math.min(1, longestSideAllowed / longestSide)

  const wholePhoto = { left: 0, top: 0, width: image.width, height: image.height }
  return drawAsJpeg(image, wholePhoto, Math.round(image.width * scale), Math.round(image.height * scale))
}

// Makes the photo of a document smaller. A PDF stays the same.
export async function shrinkDocument(file: File): Promise<File> {
  const isPdf = file.type === 'application/pdf'
  if (isPdf) return file

  return shrinkWholePhoto(file, LONGEST_DOCUMENT_SIDE)
}

// Makes the photo of a car smaller.
export function shrinkCarPhoto(photo: File): Promise<File> {
  return shrinkWholePhoto(photo, LONGEST_CAR_PHOTO_SIDE)
}
