const createTaskController = (taskService) => ({
  list: async (req, res) => {
    const result = await taskService.list(req.user, req.validatedQuery);
    res.status(200).json({ success: true, data: result });
  },
  mine: async (req, res) => {
    const result = await taskService.list(req.user, req.validatedQuery, true);
    res.status(200).json({ success: true, data: result });
  },
  get: async (req, res) => {
    const task = await taskService.getById(req.user, req.params.id);
    res.status(200).json({ success: true, data: { task } });
  },
  create: async (req, res) => {
    const task = await taskService.create(req.user, req.body, req.user._id ?? req.user.id);
    res.status(201).json({ success: true, data: { task } });
  },
  update: async (req, res) => {
    const task = await taskService.update(req.user, req.params.id, req.body);
    res.status(200).json({ success: true, data: { task } });
  },
  assign: async (req, res) => {
    const task = await taskService.assign(req.user, req.params.id, req.body.assigneeId);
    res.status(200).json({ success: true, data: { task } });
  },
  updateStatus: async (req, res) => {
    const task = await taskService.updateStatus(
      req.user,
      req.params.id,
      req.body.status,
      req.body.blockedReason
    );
    res.status(200).json({ success: true, data: { task } });
  },
  archive: async (req, res) => {
    const task = await taskService.archive(req.user, req.params.id);
    res.status(200).json({ success: true, data: { task } });
  }
});

export default createTaskController;
