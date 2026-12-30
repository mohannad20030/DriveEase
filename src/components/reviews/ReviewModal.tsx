import { useEffect, useState, type FormEvent } from 'react'
import { errorMessage } from '../../api/client'
import { createReview } from '../../api/reviewApi'
import type { BookingItem } from '../../types/booking'
import Button from '../common/Button'
import Input from '../common/Input'
import Modal from '../common/Modal'
import StarInput from './StarInput'

const MOST_LETTERS = 500

interface ReviewModalProps {
  item: BookingItem | null
  onClose: () => void
  onSaved: () => void
}

// The window where the customer rates a car after returning it.
export default function ReviewModal({ item, onClose, onSaved }: ReviewModalProps) {
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const [ratingError, setRatingError] = useState('')
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const itemId = item?.id

  useEffect(() => {
    setRating(0)
    setComment('')
    setRatingError('')
    setFormError('')
  }, [itemId])

  // Checks the stars, then sends the review.
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!item) return
    if (rating === 0) {
      setRatingError('Choose from 1 to 5 stars.')
      return
    }

    setSaving(true)
    setFormError('')
    try {
      await createReview({ bookingItemId: item.id, rating, comment })
      onSaved()
    } catch (error) {
      setFormError(errorMessage(error))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open={item !== null} title={`Review ${item?.carName ?? 'this car'}`} onClose={onClose}>
      <form className="stack" onSubmit={submit} noValidate>
        <StarInput
          value={rating}
          error={ratingError}
          onChange={(newRating) => {
            setRating(newRating)
            setRatingError('')
          }}
        />
        <Input
          label="Your comment"
          multiline
          maxLength={MOST_LETTERS}
          value={comment}
          onChange={(event) => setComment(event.target.value)}
          placeholder="How was the car?"
          hint={`Optional. ${comment.length}/${MOST_LETTERS}. Everyone can see your review, with a short name like “Maya K.”`}
        />
        {formError && <p className="field-error">{formError}</p>}
        <div className="form-actions" style={{ marginTop: 0 }}>
          <Button type="submit" loading={saving}>
            Send review
          </Button>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
        </div>
      </form>
    </Modal>
  )
}
