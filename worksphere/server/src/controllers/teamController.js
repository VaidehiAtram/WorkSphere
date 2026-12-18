const createTeamController = (teamService) => ({
  list: async (req, res) => {
    const result = await teamService.list(req.user, req.validatedQuery);
    res.status(200).json({ success: true, data: result });
  },
  get: async (req, res) => {
    const team = await teamService.getById(req.user, req.params.id);
    res.status(200).json({ success: true, data: { team } });
  },
  create: async (req, res) => {
    const team = await teamService.create(req.body, req.user._id ?? req.user.id);
    res.status(201).json({ success: true, data: { team } });
  },
  update: async (req, res) => {
    const team = await teamService.update(req.params.id, req.body);
    res.status(200).json({ success: true, data: { team } });
  },
  setManager: async (req, res) => {
    const team = await teamService.setManager(req.params.id, req.body.managerId);
    res.status(200).json({ success: true, data: { team } });
  },
  addMember: async (req, res) => {
    const team = await teamService.addMember(req.params.id, req.body.userId);
    res.status(200).json({ success: true, data: { team } });
  },
  removeMember: async (req, res) => {
    const team = await teamService.removeMember(req.params.id, req.params.userId);
    res.status(200).json({ success: true, data: { team } });
  },
  archive: async (req, res) => {
    const team = await teamService.archive(req.params.id);
    res.status(200).json({ success: true, data: { team } });
  }
});

export default createTeamController;
