# 🏢 Leave Tracker - Self-Hosted Employee Leave Management

A comprehensive, self-hosted employee leave management system designed for organizations to independently track and manage employee leave records, calculate salary deductions, and maintain complete data privacy.

## ✨ Features

### 📊 **Dashboard & Analytics**
- Real-time leave statistics and trends
- Employee on-leave status tracking
- Salary deduction calculations for excess leave
- Visual analytics and reporting

### 👥 **Employee Management**
- Add, edit, and manage employee records
- Track salary information and joining dates
- Bulk CSV import for existing employee data
- Active/inactive employee status management

### 📅 **Leave Tracking**
- Multiple leave types (Annual, Sick, Casual)
- Automatic day calculation between dates
- Year-based leave organization
- Individual employee leave histories

### 💰 **Salary Calculations**
- Automatic excess leave detection
- Configurable annual leave limits
- Salary deduction calculations based on daily rates
- Customizable working days per month

### 🔧 **Organization Configuration**
- Customizable organization name and settings
- Configurable leave policies and limits
- Timezone management
- Working day calculations

## 🚀 Quick Start

### Prerequisites
- Docker & Docker Compose
- Or: Node.js 18+ and PostgreSQL 12+

### 1-Command Deployment
```bash
# Clone the repository
git clone https://github.com/yourusername/leave-tracker-self-hosted.git
cd leave-tracker-self-hosted

# Configure environment
cp .env.example .env
# Edit .env with your settings

# Start with Docker
docker-compose up -d
```

### First-Time Setup
1. **Visit your application** (default: http://localhost:5000)
2. **Login with Replit Auth** - you'll automatically become the administrator
3. **Configure your organization** - set name, leave policies, timezone
4. **Start managing leave** - add employees and track leave records

## 📖 Documentation

- **[Complete Deployment Guide](DEPLOYMENT.md)** - Detailed setup instructions
- **[Environment Configuration](.env.example)** - All available settings
- **[Docker Setup](docker-compose.yml)** - Container configuration

## 🏗️ Architecture

### Technology Stack
- **Frontend**: React + TypeScript + Tailwind CSS
- **Backend**: Node.js + Express + TypeScript
- **Database**: PostgreSQL with Drizzle ORM
- **Authentication**: Replit Auth (OpenID Connect)
- **Deployment**: Docker + Docker Compose

### Self-Hosted Design
- **Independent instances** - each organization gets their own deployment
- **Complete data isolation** - no shared data between organizations
- **First-user admin** - automatic administrator promotion on first login
- **Organization-specific configuration** - customizable policies per instance

## 🔒 Security & Privacy

- **Data isolation** - each deployment is completely independent
- **Session-based authentication** - secure login management
- **Environment-based configuration** - secrets stored safely
- **PostgreSQL database** - reliable data persistence

## 📋 System Requirements

### Minimum Requirements
- **CPU**: 1 core
- **RAM**: 512MB
- **Storage**: 1GB
- **Network**: Internet access for authentication

### Recommended for Production
- **CPU**: 2+ cores
- **RAM**: 2GB+
- **Storage**: 10GB+ (depends on employee count)
- **Backup**: Regular database backups

## 🤝 Support

### Getting Help
- Check the [Deployment Guide](DEPLOYMENT.md) for setup issues
- Review environment variables in [.env.example](.env.example)
- Ensure all prerequisites are installed correctly

### Common Issues
- **Database connection failed**: Check DATABASE_URL format
- **Authentication not working**: Verify REPL_ID and REPLIT_DOMAINS
- **Setup wizard not appearing**: Check if admin users already exist

## 📄 License

This is a self-hosted application designed for independent organizational use. Each deployment is a separate, autonomous instance.

## 🌟 About

Built for organizations that need:
- **Complete data control** and privacy
- **Customizable leave policies** per organization
- **Independent deployment** without SaaS dependencies
- **Professional leave management** with salary calculations

---

**Ready to deploy your own Leave Tracker?** Follow the [Deployment Guide](DEPLOYMENT.md) to get started!