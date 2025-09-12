# Leave Tracker - Self-Hosted Deployment Guide

This is a comprehensive guide for deploying your own instance of Leave Tracker, a self-hosted employee leave management system.

## 🚀 Quick Start

### Option 1: Docker Compose (Recommended)

1. **Download the application files**
   ```bash
   # Clone or download this repository
   git clone [your-repo-url]
   cd leave-tracker
   ```

2. **Configure environment variables**
   ```bash
   cp .env.example .env
   # Edit .env with your configuration
   ```

3. **Start the application**
   ```bash
   docker-compose up -d
   ```

4. **Access your Leave Tracker**
   - Open your browser to `http://localhost:5000`
   - The first user to log in will automatically become the administrator

### Option 2: Manual Installation

#### Prerequisites
- Node.js 18+ 
- PostgreSQL 12+
- npm or yarn

#### Installation Steps

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Setup database**
   ```bash
   # Create PostgreSQL database
   createdb leavetracker
   
   # Set your DATABASE_URL in .env
   echo "DATABASE_URL=postgresql://username:password@localhost:5432/leavetracker" >> .env
   ```

3. **Configure environment**
   ```bash
   cp .env.example .env
   # Edit .env with your specific configuration
   ```

4. **Initialize database schema**
   ```bash
   npm run db:push
   ```

5. **Build and start**
   ```bash
   npm run build
   npm start
   ```

## ⚙️ Configuration

### Required Environment Variables

| Variable | Description | Example |
|----------|-------------|---------|
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://user:pass@host:5432/dbname` |
| `SESSION_SECRET` | Secret key for session encryption | `your-random-secret-key` |
| `REPL_ID` | Your Replit application ID | `your-repl-id` |
| `REPLIT_DOMAINS` | Comma-separated list of allowed domains | `localhost:5000,yourdomain.com` |

### Authentication Setup

This application uses Replit Auth for authentication. To set it up:

1. **Get your Replit App ID**
   - Go to your Replit project
   - The REPL_ID is your project identifier

2. **Configure domains**
   - Add your domain(s) to `REPLIT_DOMAINS`
   - For local development: `localhost:5000`
   - For production: `yourdomain.com`

3. **Session security**
   - Generate a strong random string for `SESSION_SECRET`
   - Keep this secret secure and never commit it to version control

## 🏢 First-Time Setup

When you first access your Leave Tracker instance:

1. **System Initialization**
   - The setup wizard will automatically appear
   - Log in with your Replit account
   - You'll be automatically promoted to administrator

2. **Organization Configuration**
   - Set your organization name
   - Configure leave policies (annual limit, working days)
   - Choose your timezone

3. **Start Managing Leave**
   - Add employees to your system
   - Begin tracking leave records
   - Monitor salary deductions for excess leave

## 📊 Features

### For Administrators
- **Employee Management**: Add, edit, and manage employee records
- **Leave Tracking**: Monitor all leave requests and usage
- **Salary Calculations**: Automatic deduction calculations for excess leave
- **CSV Import**: Bulk import leave records
- **Dashboard Analytics**: Real-time statistics and insights

### For Employees
- **Profile Management**: View and update personal information
- **Leave History**: Track personal leave usage and balances
- **Leave Summary**: View salary impact of leave usage

## 🔧 Maintenance

### Database Backups
```bash
# Create backup
pg_dump $DATABASE_URL > backup_$(date +%Y%m%d).sql

# Restore backup
psql $DATABASE_URL < backup_20240101.sql
```

### Updates
```bash
# Pull latest changes
git pull origin main

# Update dependencies
npm install

# Update database schema
npm run db:push

# Restart application
docker-compose restart leave-tracker
```

### Monitoring
- Check application logs: `docker-compose logs -f leave-tracker`
- Monitor database: `docker-compose logs -f postgres`
- Health check: Visit `http://your-domain/api/health` (if implemented)

## 🛡️ Security Considerations

1. **Environment Variables**
   - Never commit `.env` files to version control
   - Use strong, unique values for all secrets
   - Regularly rotate session secrets

2. **Database Security**
   - Use strong database passwords
   - Restrict database access to application only
   - Regular security updates

3. **Network Security**
   - Use HTTPS in production
   - Configure firewall rules
   - Regular security patches

## 🔍 Troubleshooting

### Common Issues

**Database Connection Failed**
- Check DATABASE_URL format
- Verify PostgreSQL is running
- Check firewall settings

**Authentication Not Working**
- Verify REPL_ID is correct
- Check REPLIT_DOMAINS includes your domain
- Ensure SESSION_SECRET is set

**First User Not Becoming Admin**
- Check database for existing admin users
- Clear browser cache and try again
- Check application logs for errors

### Getting Help
- Check application logs for error details
- Verify all environment variables are set correctly
- Ensure database schema is up to date with `npm run db:push`

## 📝 License

This is a self-hosted application designed for organizations to manage their employee leave independently. Each deployment is a separate, independent instance.