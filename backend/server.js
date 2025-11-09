const express = require('express');
const dotenv = require('dotenv');
const cors = require('cors');
const connectDB = require('./config/db');

dotenv.config();
connectDB();

const app = express();

// אפשרות לכל הדומיינים (בפיתוח)
app.use(cors());
app.use(express.json());

// נתיבים
app.use('/api/auth', require('./routes/auth'));
app.use('/api/workEntries', require('./routes/workEntries'));

const PORT = process.env.PORT || 6700;
app.listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));
