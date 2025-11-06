Dependências e pré-requisitos (Windows):

-Python 3.8+ (recomendo 3.10 ou 3.11)

-Microsoft Visual C++ Redistributable (2015–2022) x64 — necessário para alguns wheels como opencv

-Tesseract OCR (instalar e adicionar ao PATH)
com Chocolatey: choco install tesseract

-Poppler (para pdf2image) — baixar binários e adicionar bin ao PATH

Arquivos sugeridos:

-Flask
-numpy
-pillow
-opencv-python-headless
-pdf2image
-pytesseract


Instalação (Windows):
1. Instalar Python 3.10/3.11
2. Instalar Tesseract e Poppler e garantir que estejam no PATH
3. No project root:
   python -m venv venv
   .\venv\Scripts\Activate.ps1   (PowerShell) ou .\venv\Scripts\activate (CMD)
   pip install --upgrade pip
   pip install -r requirements.txt
4. Rodar app:
   python app.py
5. Abrir no navegador: http://127.0.0.1:5000