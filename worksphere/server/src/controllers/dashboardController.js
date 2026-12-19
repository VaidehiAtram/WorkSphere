const createDashboardController = (dashboardService) => ({
  get: async (req, res) => {
    const dashboard = await dashboardService.get(req.user);
    res.status(200).json({ success: true, data: { dashboard } });
  }
});

export default createDashboardController;
