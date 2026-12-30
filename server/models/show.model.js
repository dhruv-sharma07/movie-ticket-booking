const mongoose = require('mongoose')

const showSchema = new mongoose.Schema(
  {
    movie: { type: String, required: true, ref: 'movie' },
    showDateTime: { type: Date, required: true },
    showPrice: { type: Number, required: true, min: 0 },
    occupiedSeats: { type: Object, default: {} },
    reminderSent: { type: Boolean, default: false },
  },
  { minimize: false, timestamps: true }
)

showSchema.index({ showDateTime: 1 })
showSchema.index({ movie: 1, showDateTime: 1 })

const show = mongoose.models.show || mongoose.model('show', showSchema)
module.exports = show
