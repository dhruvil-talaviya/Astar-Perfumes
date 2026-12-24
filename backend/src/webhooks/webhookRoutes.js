import express, { Router } from 'express';
import {
  handleEmailProviderWebhook,
  handleRazorpayWebhook,
  handleShipmozoWebhook,
  handleShiprocketWebhook,
  handleWhatsAppWebhook,
  verifyWhatsAppWebhook
} from './webhookController.js';

const router = Router();

// Razorpay requires raw body buffer for HMAC signature verification
router.post('/razorpay', express.raw({ type: 'application/json' }), handleRazorpayWebhook);
router.post('/shiprocket', express.json(), handleShiprocketWebhook);
router.post('/shipmozo', express.json(), handleShipmozoWebhook);
router.post('/email-events', express.json(), handleEmailProviderWebhook);
router.get('/whatsapp', verifyWhatsAppWebhook);
router.post('/whatsapp', express.json(), handleWhatsAppWebhook);

export default router;
