const createDepartmentController = (departmentService) => ({
  list: async (req, res) => {
    const result = await departmentService.list(req.user, req.validatedQuery);
    res.status(200).json({ success: true, data: result });
  },
  get: async (req, res) => {
    const department = await departmentService.getById(req.user, req.params.id);
    res.status(200).json({ success: true, data: { department } });
  },
  create: async (req, res) => {
    const department = await departmentService.create(
      req.body,
      req.user._id ?? req.user.id
    );
    res.status(201).json({ success: true, data: { department } });
  },
  update: async (req, res) => {
    const department = await departmentService.update(req.params.id, req.body);
    res.status(200).json({ success: true, data: { department } });
  },
  archive: async (req, res) => {
    const department = await departmentService.archive(req.params.id);
    res.status(200).json({ success: true, data: { department } });
  }
});

export default createDepartmentController;
