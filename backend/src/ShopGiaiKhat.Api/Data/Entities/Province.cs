namespace ShopGiaiKhat.Api.Data.Entities;

public class Province
{
    public int Id { get; set; }
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;

    public ICollection<Ward> Wards { get; set; } = new List<Ward>();
}
