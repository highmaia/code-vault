# Code Vault

Gerenciador privado de códigos com controle de uso. Acesse via link, adicione lotes de códigos e clique para copiar e marcar como usado.

## Funcionalidades

- 🔐 Login com senha configurável via variável de ambiente
- 📋 Adicionar códigos em lote (por linha ou vírgula)
- ✅ Clique no código → copia automaticamente + marca como usado
- 🔴 Código usado fica visível (riscado) para histórico
- 🗑️ Limpar todos os usados de uma vez
- 📊 Contador de disponíveis / usados no topo

## Rodando localmente

```bash
pip install -r requirements.txt

# Defina as variáveis de ambiente (opcional):
# VAULT_PASSWORD=suasenha (padrão: admin123)
# SECRET_KEY=chave-secreta-longa

python app.py
```

Acesse: http://localhost:5000

## Deploy no Railway

1. Crie uma conta em [railway.app](https://railway.app)
2. Clique em **New Project → Deploy from GitHub**
3. Conecte este repositório
4. Vá em **Variables** e adicione:
   - `VAULT_PASSWORD` = sua senha personalizada
   - `SECRET_KEY` = uma string aleatória longa (ex: `openssl rand -hex 32`)
5. O Railway detectará o `Procfile` automaticamente

> ⚠️ O banco SQLite (`vault.db`) persiste dentro do container.
> Para persistência garantida, use um volume no Railway ou migre para SQLite + Railway Volume.

## Deploy no Render

1. Crie uma conta em [render.com](https://render.com)
2. Clique em **New → Web Service**
3. Conecte o repositório
4. Configure:
   - **Build Command:** `pip install -r requirements.txt`
   - **Start Command:** `gunicorn app:app --bind 0.0.0.0:$PORT`
5. Adicione as variáveis de ambiente

## Variáveis de Ambiente

| Variável | Descrição | Padrão |
|----------|-----------|--------|
| `VAULT_PASSWORD` | Senha de acesso ao painel | `admin123` |
| `SECRET_KEY` | Chave para sessões Flask | `change-this-secret-key-in-production` |
| `PORT` | Porta do servidor | `5000` |
| `DB_PATH` | Caminho do banco SQLite | `vault.db` |
