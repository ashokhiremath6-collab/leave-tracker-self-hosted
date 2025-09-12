# 🚀 Quick Start Guide

Get your Leave Tracker instance running in under 5 minutes!

## Option 1: Docker (Recommended)

### Prerequisites
- Install [Docker Desktop](https://www.docker.com/products/docker-desktop/)

### Steps
```bash
# 1. Download this repository
git clone https://github.com/yourusername/leave-tracker-self-hosted.git
cd leave-tracker-self-hosted

# 2. Setup environment
cp .env.example .env

# 3. Edit .env file with your details:
# - Change SESSION_SECRET to a random string
# - Set your REPL_ID and domain in REPLIT_DOMAINS
# - Optionally customize database settings

# 4. Start the application
docker-compose up -d

# 5. Access your Leave Tracker
# Open http://localhost:5000 in your browser
```

### First Login
1. **Login** with your Replit account
2. **You automatically become the administrator**
3. **Configure** your organization settings
4. **Start** adding employees and tracking leave!

## Option 2: Manual Installation

### Prerequisites
- Node.js 18+
- PostgreSQL 12+

### Steps
```bash
# 1. Install dependencies
npm install

# 2. Setup database
createdb leavetracker

# 3. Configure environment
cp .env.example .env
# Edit DATABASE_URL and other settings

# 4. Initialize database
npm run db:push

# 5. Build and start
npm run build
npm start
```

## Environment Variables (Required)

Edit your `.env` file:

```bash
# Database (required)
DATABASE_URL=postgresql://username:password@localhost:5432/leavetracker

# Session security (required - use a random string)
SESSION_SECRET=your-super-secret-random-string-here

# Authentication (required)
REPL_ID=your-repl-id-from-replit
REPLIT_DOMAINS=localhost:5000,yourdomain.com

# Optional
NODE_ENV=production
```

## Troubleshooting

**Can't connect to database?**
- Check if PostgreSQL is running
- Verify DATABASE_URL format
- Ensure database exists

**Authentication not working?**
- Verify REPL_ID is correct
- Check REPLIT_DOMAINS includes your domain
- Ensure SESSION_SECRET is set

**Setup wizard not appearing?**
- Only appears for completely fresh instances
- If database has existing users, you'll see the normal login

## What's Next?

1. **Add Employees** - Start building your team roster
2. **Import Data** - Use CSV import for bulk leave records
3. **Configure Policies** - Set annual leave limits and working days
4. **Monitor Usage** - Track leave balances and deductions

## Need Help?

Check the [full deployment guide](DEPLOYMENT.md) for detailed instructions and troubleshooting.