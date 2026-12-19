const createProjectController = (projectService) => ({
  list: async (req, res) => {
    const result = await projectService.list(req.user, req.validatedQuery);
    res.status(200).json({ success: true, data: result });
  },
  get: async (req, res) => {
    const project = await projectService.getById(req.user, req.params.id);
    res.status(200).json({ success: true, data: { project } });
  },
  create: async (req, res) => {
    const project = await projectService.create(
      req.user,
      req.body,
      req.user._id ?? req.user.id
    );
    res.status(201).json({ success: true, data: { project } });
  },
  update: async (req, res) => {
    const project = await projectService.update(req.user, req.params.id, req.body);
    res.status(200).json({ success: true, data: { project } });
  },
  updateStatus: async (req, res) => {
    const project = await projectService.updateStatus(req.user, req.params.id, req.body.status);
    res.status(200).json({ success: true, data: { project } });
  },
  archive: async (req, res) => {
    const project = await projectService.archive(req.params.id);
    res.status(200).json({ success: true, data: { project } });
  }
});

export default createProjectController;
