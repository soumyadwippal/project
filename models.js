import mongoose from 'mongoose';
const { Schema, model } = mongoose;
export const User = model('User', new Schema({ name: String, email: { type: String, unique: true, sparse: true }, phone: { type: String, unique: true, sparse: true }, lat: { type: Number, default: 22.57 }, lon: { type: Number, default: 88.36 } }, { timestamps: true }));
export const Otp = model('Otp', new Schema({ target: String, hash: String, attempts: { type: Number, default: 0 }, expiresAt: { type: Date, index: { expires: 0 } } }));
export const Expense = model('Expense', new Schema({ user: { type: Schema.Types.ObjectId, ref: 'User', index: true }, date: Date, category: String, crop: String, amount: Number, usedFor: String, note: String }, { timestamps: true }));
const p = new Schema({ date: String, name: String, wholesale: Number, retail: Number, unit: { type: String, default: 'kg' }, market: { type: String, default: 'kolkata' } });
p.index({ date: 1, name: 1, market: 1 }, { unique: true });
export const Price = model('Price', p);
