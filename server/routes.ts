import { Router } from 'express';
import { storage } from './storage';
import { insertEmployeeSchema, insertLeaveRequestSchema } from '@shared/schema';
import { tenantMiddleware, authMiddleware } from './middleware';

const router = Router();

// Apply middleware to all routes
router.use(tenantMiddleware);
router.use(authMiddleware);

// Employee routes
router.get('/api/employees', async (req, res) => {
  try {
    const employees = await storage.getAllEmployees(req.tenantId);
    res.json(employees);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch employees' });
  }
});

router.get('/api/employees/:id', async (req, res) => {
  try {
    const employee = await storage.getEmployee(req.params.id, req.tenantId);
    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }
    res.json(employee);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch employee' });
  }
});

router.post('/api/employees', async (req, res) => {
  try {
    const validatedData = insertEmployeeSchema.parse(req.body);
    const employee = await storage.createEmployee({ ...validatedData, tenantId: req.tenantId });
    res.status(201).json(employee);
  } catch (error) {
    res.status(400).json({ error: 'Invalid employee data', details: error });
  }
});

router.put('/api/employees/:id', async (req, res) => {
  try {
    const validatedData = insertEmployeeSchema.partial().parse(req.body);
    const employee = await storage.updateEmployee(req.params.id, validatedData, req.tenantId);
    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }
    res.json(employee);
  } catch (error) {
    res.status(400).json({ error: 'Invalid employee data', details: error });
  }
});

// Leave request routes
router.get('/api/leave-requests', async (req, res) => {
  try {
    const { status } = req.query;
    const requests = await storage.getAllLeaveRequests(
      req.tenantId, 
      status ? String(status) : undefined
    );
    res.json(requests);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch leave requests' });
  }
});

router.get('/api/employees/:employeeId/leave-requests', async (req, res) => {
  try {
    const { year } = req.query;
    const requests = await storage.getLeaveRequestsByEmployee(
      req.params.employeeId,
      req.tenantId,
      year ? parseInt(String(year)) : undefined
    );
    res.json(requests);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch employee leave requests' });
  }
});

router.post('/api/leave-requests', async (req, res) => {
  try {
    const validatedData = insertLeaveRequestSchema.parse(req.body);
    const request = await storage.createLeaveRequest({ ...validatedData, tenantId: req.tenantId });
    res.status(201).json(request);
  } catch (error) {
    res.status(400).json({ error: 'Invalid leave request data', details: error });
  }
});

router.put('/api/leave-requests/:id', async (req, res) => {
  try {
    const validatedData = insertLeaveRequestSchema.partial().parse(req.body);
    const request = await storage.updateLeaveRequest(req.params.id, validatedData, req.tenantId);
    if (!request) {
      return res.status(404).json({ error: 'Leave request not found' });
    }
    res.json(request);
  } catch (error) {
    res.status(400).json({ error: 'Invalid leave request data', details: error });
  }
});

router.delete('/api/leave-requests/:id', async (req, res) => {
  try {
    const deleted = await storage.deleteLeaveRequest(req.params.id, req.tenantId);
    if (!deleted) {
      return res.status(404).json({ error: 'Leave request not found' });
    }
    res.status(204).send();
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete leave request' });
  }
});

// Leave balance routes
router.get('/api/employees/:employeeId/leave-balance', async (req, res) => {
  try {
    const { year } = req.query;
    const balance = await storage.getEmployeeLeaveBalance(
      req.params.employeeId,
      req.tenantId,
      year ? parseInt(String(year)) : undefined
    );
    res.json(balance);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch leave balance' });
  }
});

// Dashboard routes
router.get('/api/dashboard/stats', async (req, res) => {
  try {
    const stats = await storage.getDashboardStats(req.tenantId);
    res.json(stats);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch dashboard stats' });
  }
});

export default router;