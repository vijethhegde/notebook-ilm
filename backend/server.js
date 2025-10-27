import express from 'express';
import cors from 'cors';
import bodyParser from 'body-parser';
import pdfRoutes from './routes/pdf.js';

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(bodyParser.json());
app.use('/api/pdf', pdfRoutes);

app.listen(PORT, () => {
  console.log(`Backend running on http://localhost:${PORT}`);
});
